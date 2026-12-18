import React, { useState } from "react";
import { Link, Redirect, useLocation } from "wouter";
import { AuthenticateWithRedirectCallback, useClerk, useUser } from "@clerk/react";
import { useSignIn, useSignUp } from "@clerk/react/legacy";
import { Eye, EyeOff, Loader2, ArrowLeft, CheckCircle2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function useClerkCapabilities() {
  const clerk = useClerk();
  const env = (clerk as unknown as { __internal_environment?: any })?.__internal_environment;
  const social = env?.userSettings?.social;
  const attrs = env?.userSettings?.attributes;
  return {
    googleEnabled: Boolean(social?.oauth_google?.enabled),
    usernameEnabled: Boolean(attrs?.username?.enabled),
  };
}

function formatClerkError(err: unknown): string {
  const anyErr = err as { errors?: Array<{ code?: string; message?: string; longMessage?: string }> };
  const first = anyErr?.errors?.[0];
  if (!first) return "Não foi possível concluir. Tente novamente.";
  switch (first.code) {
    case "form_identifier_exists":
      return "Este e-mail ou nome de usuário já está em uso.";
    case "form_identifier_not_found":
      return "Conta não encontrada. Verifique o e-mail ou nome de usuário.";
    case "form_password_incorrect":
      return "Senha incorreta. Tente novamente.";
    case "form_password_pwned":
      return "Esta senha é muito comum. Escolha uma senha mais segura com letras e números.";
    case "form_password_length_too_short":
      return "A senha precisa ter pelo menos 8 caracteres.";
    case "form_username_invalid_character":
    case "form_username_invalid_length":
      return "Nome de usuário inválido. Use apenas letras, números ou _ (mínimo 4 caracteres).";
    case "form_code_incorrect":
      return "Código incorreto ou expirado. Verifique seu e-mail e tente novamente.";
    case "verification_expired":
      return "O código expirou. Clique em reenviar código.";
    default:
      return first.longMessage || first.message || "Erro ao processar solicitação.";
  }
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-background flex flex-col items-center justify-center px-4 py-8">
      <div className="mb-6 flex items-center gap-2.5">
        <Link href="/" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
          <img src="/logo.svg" alt="Plano Aprovação" className="w-8 h-8" />
          <span className="font-bold text-xl text-primary">Plano Aprovação</span>
        </Link>
      </div>
      {children}
      <p className="mt-6 text-xs text-muted-foreground text-center">
        ENCCEJA 2027 · Plataforma de preparação completa
      </p>
    </div>
  );
}

export function SSOCallbackPage() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center flex-col gap-3 bg-background px-4">
      <div className="w-8 h-8 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      <p className="text-sm text-muted-foreground">Conectando sua conta Google...</p>
      <AuthenticateWithRedirectCallback
        signInForceRedirectUrl={`${basePath}/dashboard`}
        signUpForceRedirectUrl={`${basePath}/onboarding`}
      />
    </div>
  );
}

export function CustomSignUpPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { isLoaded, signUp, setActive } = useSignUp();
  const { googleEnabled, usernameEnabled } = useClerkCapabilities();
  const [, setLocation] = useLocation();

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (userLoaded && isSignedIn) {
    return <Redirect to="/dashboard" />;
  }

  async function handleGoogleSignUp() {
    if (!isLoaded || !signUp) return;
    setError(null);
    try {
      await signUp.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `${basePath}/sso-callback`,
        redirectUrlComplete: `${basePath}/onboarding`,
      });
    } catch (err) {
      setError(formatClerkError(err));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signUp) return;
    setError(null);
    setInfo(null);

    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, "");
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    if (!cleanUsername || cleanUsername.length < 4) {
      setError("Escolha um nome de usuário com pelo menos 4 caracteres.");
      return;
    }
    if (!/^[a-z0-9_.-]+$/.test(cleanUsername)) {
      setError("Nome de usuário pode conter apenas letras, números, ponto, hífen ou _.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Informe um e-mail válido.");
      return;
    }
    if (password.length < 8) {
      setError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("A confirmação de senha não confere.");
      return;
    }

    const nameParts = (cleanName || cleanUsername).split(/\s+/);
    const firstName = nameParts[0] || cleanUsername;
    const lastName = nameParts.slice(1).join(" ") || undefined;

    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        emailAddress: cleanEmail,
        password,
        firstName,
        ...(lastName ? { lastName } : {}),
        unsafeMetadata: { username: cleanUsername },
      };
      if (usernameEnabled) {
        payload.username = cleanUsername;
      }

      const result = await signUp.create(payload);

      if (result.status === "complete" && result.createdSessionId) {
        await setActive({ session: result.createdSessionId });
        setLocation("/onboarding");
        return;
      }

      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setVerifying(true);
      setInfo(`Enviamos um código de verificação para ${cleanEmail}.`);
    } catch (err) {
      setError(formatClerkError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signUp) return;
    setError(null);
    setLoading(true);
    try {
      const attempt = await signUp.attemptEmailAddressVerification({ code: code.trim() });
      if (attempt.status === "complete" && attempt.createdSessionId) {
        await setActive({ session: attempt.createdSessionId });
        setLocation("/onboarding");
        return;
      }
      setError("Verificação incompleta. Confira o código e tente novamente.");
    } catch (err) {
      setError(formatClerkError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendCode() {
    if (!isLoaded || !signUp) return;
    setError(null);
    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setInfo("Novo código enviado para o seu e-mail!");
    } catch (err) {
      setError(formatClerkError(err));
    }
  }

  return (
    <AuthShell>
      <Card className="w-full max-w-[440px] border shadow-xl rounded-2xl">
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-2xl font-bold text-center">
            {verifying ? "Confirme seu e-mail" : "Criar conta gratuita"}
          </CardTitle>
          <CardDescription className="text-center">
            {verifying
              ? "Digite o código de 6 dígitos que enviamos para ativar seus 5 dias grátis."
              : "Ganhe 5 dias grátis para testar todas as salas e professores."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs sm:text-sm text-destructive">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800 flex items-center gap-2">
              <MailCheck className="w-4 h-4 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {verifying ? (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="signup-code">Código de verificação</Label>
                <Input
                  id="signup-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="h-11 text-center tracking-widest font-mono text-lg"
                  required
                />
              </div>
              <Button type="submit" className="w-full h-11 font-semibold" disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                Confirmar e entrar
              </Button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => { setVerifying(false); setCode(""); setError(null); }}
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Alterar dados
                </button>
                <button
                  type="button"
                  onClick={handleResendCode}
                  className="text-primary font-medium hover:underline"
                >
                  Reenviar código
                </button>
              </div>
            </form>
          ) : (
            <>
              {googleEnabled && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-11 font-medium gap-2.5"
                    onClick={handleGoogleSignUp}
                    disabled={!isLoaded || loading}
                  >
                    <GoogleIcon />
                    Continuar com Google
                  </Button>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">ou preencha seus dados</span>
                    </div>
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-name">Nome completo</Label>
                  <Input
                    id="signup-name"
                    type="text"
                    placeholder="Ex.: Maria Silva"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-username">Nome de usuário</Label>
                  <Input
                    id="signup-username"
                    type="text"
                    autoComplete="username"
                    placeholder="Ex.: mariasilva"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="h-10"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-email">E-mail</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-10"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-password">Senha</Label>
                  <div className="relative">
                    <Input
                      id="signup-password"
                      type={showPass ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Mínimo 8 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-confirm">Confirmar senha</Label>
                  <div className="relative">
                    <Input
                      id="signup-confirm"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Digite a senha novamente"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="h-10 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {confirmPassword && password !== confirmPassword && (
                    <p className="text-[11px] text-destructive">As senhas não coincidem.</p>
                  )}
                </div>

                <div id="clerk-captcha" />

                <Button type="submit" className="w-full h-11 font-semibold" disabled={!isLoaded || loading}>
                  {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                  Criar conta e testar grátis
                </Button>
              </form>

              <p className="text-xs text-center text-muted-foreground pt-1">
                Já tem uma conta?{" "}
                <Link href="/sign-in" className="text-primary font-semibold hover:underline">
                  Entrar
                </Link>
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  );
}

export function CustomSignInPage() {
  const { isSignedIn, isLoaded: userLoaded } = useUser();
  const { isLoaded, signIn, setActive } = useSignIn();
  const { googleEnabled } = useClerkCapabilities();
  const [, setLocation] = useLocation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const [resetMode, setResetMode] = useState<"none" | "email" | "code">("none");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (userLoaded && isSignedIn) {
    return <Redirect to="/dashboard" />;
  }

  async function handleGoogleSignIn() {
    if (!isLoaded || !signIn) return;
    setError(null);
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `${basePath}/sso-callback`,
        redirectUrlComplete: `${basePath}/dashboard`,
      });
    } catch (err) {
      setError(formatClerkError(err));
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError(null);
    setLoading(true);
    try {
      const result = await signIn.create({
        identifier: identifier.trim(),
        password,
      });
      if (result.status === "complete" && result.createdSessionId) {
        await setActive({ session: result.createdSessionId });
        setLocation("/dashboard");
        return;
      }
      setError("Não foi possível concluir o login. Confira suas credenciais.");
    } catch (err) {
      setError(formatClerkError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSendResetCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError(null);
    setLoading(true);
    try {
      await signIn.create({
        strategy: "reset_password_email_code",
        identifier: identifier.trim(),
      });
      setResetMode("code");
      setInfo("Enviamos o código de recuperação para o seu e-mail.");
    } catch (err) {
      setError(formatClerkError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResetSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError(null);
    if (newPassword.length < 8) {
      setError("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError("A confirmação de senha não confere.");
      return;
    }
    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: "reset_password_email_code",
        code: resetCode.trim(),
        password: newPassword,
      });
      if (result.status === "complete" && result.createdSessionId) {
        await setActive({ session: result.createdSessionId });
        setLocation("/dashboard");
        return;
      }
      setError("Código inválido ou expirado.");
    } catch (err) {
      setError(formatClerkError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      <Card className="w-full max-w-[440px] border shadow-xl rounded-2xl">
        <CardHeader className="space-y-1 pb-4">
          <CardTitle className="text-2xl font-bold text-center">
            {resetMode === "none" ? "Entrar na plataforma" : "Recuperar senha"}
          </CardTitle>
          <CardDescription className="text-center">
            {resetMode === "none"
              ? "Acesse sua conta para continuar estudando."
              : resetMode === "email"
              ? "Informe seu e-mail para receber o código de recuperação."
              : "Digite o código recebido por e-mail e defina uma nova senha."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs sm:text-sm text-destructive">
              {error}
            </div>
          )}
          {info && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm text-emerald-800">
              {info}
            </div>
          )}

          {resetMode === "email" ? (
            <form onSubmit={handleSendResetCode} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="reset-email">E-mail da conta</Label>
                <Input
                  id="reset-email"
                  type="email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="seuemail@exemplo.com"
                  className="h-10"
                  required
                />
              </div>
              <Button type="submit" className="w-full h-11 font-semibold" disabled={loading}>
                {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Enviar código
              </Button>
              <button
                type="button"
                onClick={() => { setResetMode("none"); setError(null); setInfo(null); }}
                className="w-full text-xs text-muted-foreground hover:text-foreground text-center"
              >
                Voltar para o login
              </button>
            </form>
          ) : resetMode === "code" ? (
            <form onSubmit={handleResetSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="reset-code">Código de recuperação</Label>
                <Input
                  id="reset-code"
                  inputMode="numeric"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="000000"
                  className="h-10 text-center font-mono tracking-widest"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-pass">Nova senha</Label>
                <Input
                  id="reset-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                  className="h-10"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm">Confirmar nova senha</Label>
                <Input
                  id="reset-confirm"
                  type="password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Digite a senha novamente"
                  className="h-10"
                  required
                />
              </div>
              <Button type="submit" className="w-full h-11 font-semibold" disabled={loading}>
                {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                Salvar nova senha e entrar
              </Button>
            </form>
          ) : (
            <>
              {googleEnabled && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-11 font-medium gap-2.5"
                    onClick={handleGoogleSignIn}
                    disabled={!isLoaded || loading}
                  >
                    <GoogleIcon />
                    Continuar com Google
                  </Button>
                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-card px-2 text-muted-foreground">ou entre com suas credenciais</span>
                    </div>
                  </div>
                </>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="signin-identifier">E-mail ou Nome de usuário</Label>
                  <Input
                    id="signin-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="seuemail@exemplo.com"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="h-10"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="signin-password">Senha</Label>
                    <button
                      type="button"
                      onClick={() => { setResetMode("email"); setError(null); setInfo(null); }}
                      className="text-xs text-primary hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="signin-password"
                      type={showPass ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      tabIndex={-1}
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" className="w-full h-11 font-semibold" disabled={!isLoaded || loading}>
                  {loading && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                  Entrar
                </Button>
              </form>

              <p className="text-xs text-center text-muted-foreground pt-1">
                Ainda não tem conta?{" "}
                <Link href="/sign-up" className="text-primary font-semibold hover:underline">
                  Testar grátis por 5 dias
                </Link>
              </p>
            </>
          )}
        </CardContent>
      </Card>
    </AuthShell>
  );
}
