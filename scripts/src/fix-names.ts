import { createClerkClient } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, or, isNull, sql } from "drizzle-orm";

const clerkClient = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

function isPlaceholderEmail(email: string) {
  return !email || email.endsWith("@placeholder.com");
}

async function main() {
  console.log("🔍 Buscando usuários com nome genérico...");

  const users = await db
    .select()
    .from(usersTable)
    .where(
      or(
        eq(usersTable.name, "Aluno"),
        eq(usersTable.name, ""),
        isNull(usersTable.name as any),
        sql`trim(${usersTable.name}) = ''`
      )
    );

  console.log(`📋 ${users.length} usuário(s) encontrado(s) para atualizar.`);

  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const user of users) {
    try {
      const clerkUser = await clerkClient.users.getUser(user.clerkId);

      const name = [clerkUser.firstName, clerkUser.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();

      if (!name) {
        console.log(`⚠️  Clerk sem nome para ${user.clerkId} — mantendo "${user.name}"`);
        skipped++;
        continue;
      }

      const primaryEmailObj = clerkUser.emailAddresses.find(
        (e) => e.id === clerkUser.primaryEmailAddressId
      );
      const clerkEmail =
        primaryEmailObj?.emailAddress ||
        clerkUser.emailAddresses[0]?.emailAddress;

      // Only overwrite email if current is a placeholder; keep real emails as-is
      const email = isPlaceholderEmail(user.email) && clerkEmail ? clerkEmail : user.email;
      // Only update avatarUrl if not already set
      const avatarUrl = user.avatarUrl || clerkUser.imageUrl || null;

      await db
        .update(usersTable)
        .set({ name, email, avatarUrl })
        .where(eq(usersTable.id, user.id));

      console.log(`✅ ${user.clerkId} → "${name}" (${email})`);
      updated++;
    } catch (err) {
      console.error(`❌ Erro ao buscar ${user.clerkId}:`, err);
      failed++;
    }
  }

  console.log("\n=== Resultado ===");
  console.log(`✅ Atualizados: ${updated}`);
  console.log(`⚠️  Sem nome no Clerk: ${skipped}`);
  console.log(`❌ Erros: ${failed}`);
}

main().catch(console.error);
