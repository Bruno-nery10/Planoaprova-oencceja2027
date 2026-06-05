import React from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { BookOpen, Target, Trophy, Clock, ChevronRight, CheckCircle2 } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="py-6 px-6 md:px-12 flex items-center justify-between border-b bg-card">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="Plano Aprovação" className="w-8 h-8" />
          <span className="font-bold text-xl text-primary">Plano Aprovação</span>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/sign-in" className="text-sm font-medium hover:text-primary transition-colors">
            Entrar
          </Link>
          <Button asChild>
            <Link href="/sign-up">Começar Agora</Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        <section className="py-20 md:py-32 px-6 text-center max-w-4xl mx-auto">
          <div className="inline-flex items-center justify-center px-4 py-1.5 mb-6 rounded-full bg-primary/10 text-primary text-sm font-medium">
            <Trophy className="w-4 h-4 mr-2" />
            O seu certificado está mais perto do que você imagina
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-6 text-foreground">
            Conquiste seu <span className="text-primary">Diploma</span> com o Plano Aprovação
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto">
            A plataforma completa e motivadora para estudantes do ENCCEJA. Estude no seu ritmo, ganhe conquistas e prepare-se com quem entende.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" className="w-full sm:w-auto text-lg h-14 px-8" asChild>
              <Link href="/sign-up">
                Criar Conta Grátis <ChevronRight className="w-5 h-5 ml-2" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="w-full sm:w-auto text-lg h-14 px-8" asChild>
              <Link href="/sign-in">Já tenho conta</Link>
            </Button>
          </div>
        </section>

        <section className="py-20 bg-secondary/50 px-6">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-16">
              <h2 className="text-3xl font-bold mb-4">Por que escolher o Plano Aprovação?</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto">Tudo que você precisa para ser aprovado no Ensino Fundamental ou Médio.</p>
            </div>
            
            <div className="grid md:grid-cols-3 gap-8">
              <div className="bg-card p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6">
                  <Target className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Foco no que importa</h3>
                <p className="text-muted-foreground">Conteúdo direto ao ponto, baseado nas questões que mais caem nas provas do ENCCEJA.</p>
              </div>
              
              <div className="bg-card p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">Prática Constante</h3>
                <p className="text-muted-foreground">Simulados, redações com correção por IA e milhares de questões comentadas.</p>
              </div>
              
              <div className="bg-card p-8 rounded-2xl border shadow-sm flex flex-col items-start">
                <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-6">
                  <Clock className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-semibold mb-3">No seu ritmo</h3>
                <p className="text-muted-foreground">Estude quando e onde puder. Acompanhamos seu progresso para você não se perder.</p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="py-10 border-t bg-card text-center text-muted-foreground">
        <p>© {new Date().getFullYear()} Plano Aprovação. Todos os direitos reservados.</p>
        <p className="mt-3">
          <Link href="/admin-login" className="text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors">
            Acesso administrativo
          </Link>
        </p>
      </footer>
    </div>
  );
}