import { createClerkClient } from "@clerk/express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, or, isNull } from "drizzle-orm";

const clerkClient = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

async function main() {
  console.log("🔍 Buscando usuários com nome genérico...");

  const users = await db
    .select()
    .from(usersTable)
    .where(or(eq(usersTable.name, "Aluno"), isNull(usersTable.name as any)));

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
        console.log(`⚠️  Clerk sem nome para ${user.clerkId} — mantendo "Aluno"`);
        skipped++;
        continue;
      }

      const primaryEmailObj = clerkUser.emailAddresses.find(
        (e) => e.id === clerkUser.primaryEmailAddressId
      );
      const email =
        primaryEmailObj?.emailAddress ||
        clerkUser.emailAddresses[0]?.emailAddress ||
        user.email;

      const avatarUrl = clerkUser.imageUrl || user.avatarUrl;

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
