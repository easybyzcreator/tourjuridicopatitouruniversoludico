/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { db } from './firebase'; // Initialize Firebase
import { collection, addDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink, 
  Calendar, 
  Phone, 
  Mail, 
  User, 
  Hash, 
  School, 
  MapPin, 
  Plane, 
  Scale, 
  ShieldCheck,
  ArrowRight,
  Info,
  MessageCircle
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type FormData = {
  nome: string;
  cpf: string;
  whatsapp: string;
  email: string;
  dataNascimento: string;
  unidade: 'Saquarema' | 'Cabo Frio' | '';
  turmaSala: string;
};

export default function App() {
  const [formData, setFormData] = useState<FormData>({
    nome: '',
    cpf: '',
    whatsapp: '',
    email: '',
    dataNascimento: '',
    unidade: '',
    turmaSala: '',
  });

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [regNumber, setRegNumber] = useState<number | null>(null);

  const validateCPF = (cpf: string) => {
    console.log('Validando CPF:', cpf);
    const cleanCPF = cpf.replace(/\D/g, '');
    if (cleanCPF.length !== 11) {
      console.warn('CPF inválido: comprimento incorreto', cleanCPF.length);
      return false;
    }
    if (/^(\d)\1{10}$/.test(cleanCPF)) {
      console.warn('CPF inválido: números repetidos');
      return false;
    }

    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(cleanCPF.charAt(i)) * (10 - i);
    let rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    if (rev !== parseInt(cleanCPF.charAt(9))) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(cleanCPF.charAt(i)) * (11 - i);
    rev = 11 - (sum % 11);
    if (rev === 10 || rev === 11) rev = 0;
    if (rev !== parseInt(cleanCPF.charAt(10))) return false;

    return true;
  };

  const validateEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const maskCPF = (value: string) => {
    return value
      .replace(/\D/g, '')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})/, '$1-$2')
      .replace(/(-\d{2})\d+?$/, '$1');
  };

  const maskPhone = (value: string) => {
    return value
      .replace(/\D/g, '')
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{5})(\d)/, '$1-$2')
      .replace(/(-\d{4})\d+?$/, '$1');
  };

  const maskDate = (value: string) => {
    return value
      .replace(/\D/g, '')
      .replace(/(\d{2})(\d)/, '$1/$2')
      .replace(/(\d{2})(\d)/, '$1/$2')
      .replace(/(\/\d{4})\d+?$/, '$1');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    let maskedValue = value;

    if (name === 'cpf') maskedValue = maskCPF(value);
    if (name === 'whatsapp') maskedValue = maskPhone(value);
    if (name === 'dataNascimento') maskedValue = maskDate(value);

    setFormData((prev) => ({ ...prev, [name]: maskedValue }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log('Iniciando submissão do formulário...', formData);

    if (!validateCPF(formData.cpf)) {
      console.warn('CPF inválido:', formData.cpf);
      alert('Por favor, insira um CPF válido.');
      return;
    }

    if (!validateEmail(formData.email)) {
      console.warn('E-mail inválido:', formData.email);
      alert('Por favor, insira um e-mail válido.');
      return;
    }

    if (!formData.unidade) {
      console.warn('Unidade não selecionada');
      alert('Por favor, selecione uma unidade.');
      return;
    }

    setIsSubmitting(true);
    console.log('Estado alterado para isSubmitting = true. Iniciando transação no Firestore...');

    try {
      // 1. Salvar no Firestore e obter número sequencial usando Transação
      const registrationNumber = await runTransaction(db, async (transaction) => {
        console.log('Dentro da transação...');
        const unitCounterId = `counter_${formData.unidade.replace(/\s+/g, '_')}`;
        const counterDocRef = doc(db, 'config', unitCounterId);
        const counterDoc = await transaction.get(counterDocRef);
        
        let newCount = 1;
        if (counterDoc.exists()) {
          newCount = (counterDoc.data()?.count || 0) + 1;
          transaction.update(counterDocRef, { count: newCount });
        } else {
          transaction.set(counterDocRef, { count: 1 });
        }
        
        // Salvar o lead no Firestore
        const leadRef = doc(collection(db, 'inscricoes'));
        transaction.set(leadRef, {
          ...formData,
          numeroInscricao: newCount,
          createdAt: serverTimestamp()
        });
        
        console.log('Transação preparada com sucesso para o número:', newCount);
        return newCount;
      });

      console.log('Transação concluída. Número:', registrationNumber);
      setRegNumber(registrationNumber);
      setIsSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // 2. Enviar para o servidor (que envia para o Google Sheets) - AGORA EM SEGUNDO PLANO
      fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, numeroInscricao: registrationNumber }),
      }).then(response => {
        if (response.ok) {
          console.log('Dados enviados para Google Sheets com sucesso!');
        } else {
          console.warn('Aviso: Erro ao salvar na planilha (status:', response.status, ')');
        }
      }).catch(sheetError => {
        console.error('Erro de conexão com a API da planilha:', sheetError);
      });

    } catch (error) {
      console.error('Erro detalhado na inscrição:', error);
      alert('Erro ao processar inscrição: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-xl w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
        >
          <div className="bg-brand p-8 text-center text-white">
            <div className="flex justify-center mb-4">
              <div className="bg-white/20 p-4 rounded-full backdrop-blur-sm">
                <CheckCircle2 className="w-12 h-12 text-green-400" />
              </div>
            </div>
            <h1 className="text-3xl font-bold mb-2">
              {regNumber && regNumber > 18 ? 'Lista de Espera' : 'Inscrição Recebida!'}
            </h1>
            <p className="text-brand-soft">
              {regNumber && regNumber > 18 
                ? `As vagas principais para a unidade ${formData.unidade} foram preenchidas.` 
                : 'Seus dados foram processados com sucesso.'}
            </p>
          </div>
          
          <div className="p-8 text-center">
            <div className="mb-6 p-4 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
              <p className="text-slate-500 text-sm uppercase font-bold tracking-widest mb-1">
                {regNumber && regNumber <= 3 
                  ? `Teste de Sistema ${regNumber}` 
                  : regNumber && regNumber > 18 
                    ? `Lista de Espera - ${formData.unidade}` 
                    : `Número de Inscrição - ${formData.unidade}`}
              </p>
              <p className="text-4xl font-black text-brand">
                {regNumber && regNumber <= 3 
                  ? `TESTE ${regNumber}` 
                  : regNumber && regNumber > 18
                    ? `ESPERA #${(regNumber - 18).toString().padStart(3, '0')}`
                    : `#${(regNumber ? regNumber - 3 : 0).toString().padStart(3, '0')}`}
              </p>
            </div>

            {regNumber && regNumber > 18 ? (
              <div className="bg-blue-50 p-6 rounded-xl border border-blue-100 mb-8 text-left">
                <p className="text-blue-900 font-medium leading-relaxed">
                  <strong>Atenção:</strong> Atingimos o limite das 15 vagas iniciais para a unidade <strong>{formData.unidade}</strong>. 
                  <br /><br />
                  Seu cadastro foi recebido com sucesso, mas você está na <strong>lista de espera</strong> (posição #{regNumber - 18}). 
                  Aguarde o contato da organização para confirmação de abertura de novas vagas.
                </p>
              </div>
            ) : (
              <p className="text-lg text-slate-600 mb-8 leading-relaxed">
                {regNumber && regNumber <= 3 
                  ? 'Este é um preenchimento de teste. O sistema está funcionando corretamente.'
                  : <>Para garantir sua vaga na unidade <span className="font-bold">{formData.unidade}</span>, realize o pagamento da taxa de reserva de <span className="font-bold text-brand">R$ 150,00 (PIX)</span> clicando no botão abaixo:</>}
              </p>
            )}
            
            {(regNumber === null || (regNumber > 3 && regNumber <= 18)) && (
              <a 
                href="https://www.asaas.com/c/5ecg24s7vv9y6fn4"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-3 w-full px-8 py-4 bg-brand hover:bg-brand-light text-white text-xl font-bold rounded-xl transition-all shadow-lg hover:shadow-brand-soft transform hover:-translate-y-1"
              >
                PAGAR RESERVA VIA PIX
                <ExternalLink className="w-6 h-6" />
              </a>
            )}

            <div className="mt-8 p-4 bg-amber-50 rounded-lg border border-amber-100 flex items-start gap-3 text-left">
              <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p><strong>Atenção:</strong> A reserva só é confirmada após a compensação do pagamento.</p>
                <p className="mt-1 text-xs opacity-80 italic">obs: somente a inscrição sem o pagamento não garante a sua vaga.</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-brand-soft">
      
      {/* Hero Section with Brasília Context */}
      <div className="relative h-[400px] w-full overflow-hidden">
        <img 
          src="https://i.ibb.co/N6YMSGT8/Non-Text-Magic-Studio-Magic-Design-for-Presentations-L-P-2.png" 
          alt="Tour Jurídico Brasília" 
          className="absolute inset-0 w-full h-full object-cover"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-brand via-brand/60 to-transparent" />
        
        <div className="absolute inset-0 flex items-end justify-center pb-12 px-4">
          <div className="max-w-4xl w-full text-center sm:text-left">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand text-white text-xs font-bold uppercase tracking-widest rounded-full mb-4">
                <Plane className="w-3 h-3" />
                Brasília 2026
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold text-white mb-4 tracking-tight">
                Tour Jurídico Brasília 2026
              </h1>
              <p className="text-lg sm:text-xl text-slate-200 font-medium max-w-2xl">
                Uma imersão exclusiva no coração do Poder Judiciário brasileiro para alunos de Direito da Estácio de Sá.
              </p>
            </motion.div>
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 py-12 -mt-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Sidebar Info */}
          <div className="lg:col-span-1 space-y-6">
            <section className="bg-white rounded-2xl shadow-xl p-6 border border-slate-100">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-brand">
                <Calendar className="w-5 h-5" />
                Detalhes do Evento
              </h2>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-brand-soft rounded-lg text-brand">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Data</p>
                    <p className="font-semibold">17 a 19 de agosto de 2026</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-brand-soft rounded-lg text-brand">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Destino</p>
                    <p className="font-semibold">Brasília, DF</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-brand-soft rounded-lg text-brand">
                    <Scale className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Público</p>
                    <p className="font-semibold">Direito - Estácio (Saquarema & Cabo Frio)</p>
                  </div>
                </div>
                <div className="flex items-start gap-3 pt-2 border-t border-slate-100">
                  <div className="p-2 bg-brand-soft rounded-lg text-brand">
                    <Info className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Investimento total</p>
                    <p className="font-semibold text-brand">R$ 2.430,00/pessoa</p>
                    <p className="text-xs text-slate-500">Apto quádruplo</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-brand rounded-2xl shadow-xl p-6 text-white">
              <div className="flex items-center gap-2 mb-4 text-white">
                <ShieldCheck className="w-6 h-6" />
                <h2 className="text-lg font-bold">Termos de Reserva</h2>
              </div>
              <div className="space-y-4 text-sm leading-relaxed">
                <p className="text-white">
                  Os dados destinam-se exclusivamente à reserva imediata e emissão do bilhete aéreo.
                </p>
                <div className="py-3 border-y border-white/20">
                  <p className="text-2xl font-bold text-white">R$ 150,00</p>
                  <p className="text-white text-xs uppercase font-bold">Taxa de Reserva</p>
                </div>
                <p className="text-white italic opacity-90">
                  * Não haverá devolução do valor nem substituição de passageiro após o pagamento.
                </p>
                <p className="text-white italic opacity-90">
                  * Realização condicionada ao mínimo de 30 pagantes.
                </p>
              </div>
            </section>
          </div>

          {/* Form Area */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100">
              <div className="p-8 border-b border-slate-100 bg-slate-50/50">
                <h2 className="text-2xl font-bold text-slate-900">Formulário de Inscrição</h2>
                <p className="text-slate-500 mt-1">Preencha todos os campos obrigatórios para reservar sua vaga.</p>
              </div>

              <form onSubmit={handleSubmit} className="p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* Nome Completo */}
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-2">Nome Completo *</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="text"
                        name="nome"
                        value={formData.nome}
                        onChange={handleChange}
                        placeholder="Como consta no seu RG"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* CPF */}
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">CPF *</label>
                    <div className="relative">
                      <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="text"
                        name="cpf"
                        value={formData.cpf}
                        onChange={handleChange}
                        placeholder="000.000.000-00"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* WhatsApp */}
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">WhatsApp *</label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="tel"
                        name="whatsapp"
                        value={formData.whatsapp}
                        onChange={handleChange}
                        placeholder="(00) 00000-0000"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* E-mail */}
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-2">E-mail *</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="email"
                        name="email"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="seuemail@exemplo.com"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* Data de Nascimento */}
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Data de Nascimento *</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="text"
                        name="dataNascimento"
                        value={formData.dataNascimento}
                        onChange={handleChange}
                        placeholder="DD/MM/AAAA"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* Período */}
                  <div>
                    <label className="block text-sm font-bold text-slate-700 mb-2">Período *</label>
                    <div className="relative">
                      <School className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input
                        required
                        type="text"
                        name="turmaSala"
                        value={formData.turmaSala}
                        onChange={handleChange}
                        placeholder="Ex: 5º Período"
                        className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                      />
                    </div>
                  </div>

                  {/* Unidade de Origem */}
                  <div className="md:col-span-2">
                    <label className="block text-sm font-bold text-slate-700 mb-3">Unidade de Origem *</label>
                    <div className="grid grid-cols-2 gap-4">
                      {(['Saquarema', 'Cabo Frio'] as const).map((unidade) => (
                        <label 
                          key={unidade} 
                          className={cn(
                            "flex items-center justify-center p-4 rounded-xl border-2 cursor-pointer transition-all font-semibold",
                            formData.unidade === unidade 
                              ? "bg-brand-soft border-brand text-brand shadow-sm" 
                              : "bg-white border-slate-100 text-slate-500 hover:border-slate-200"
                          )}
                        >
                          <input
                            required
                            type="radio"
                            name="unidade"
                            value={unidade}
                            checked={formData.unidade === unidade}
                            onChange={handleChange}
                            className="sr-only"
                          />
                          {unidade}
                        </label>
                      ))}
                    </div>
                  </div>

                </div>

                <div className="pt-6">
                  <button
                    disabled={isSubmitting}
                    type="submit"
                    className={cn(
                      "w-full py-4 bg-brand hover:bg-brand-light text-white font-extrabold text-lg rounded-xl transition-all shadow-xl hover:shadow-brand-soft flex items-center justify-center gap-2 group",
                      isSubmitting && "opacity-70 cursor-not-allowed"
                    )}
                  >
                    {isSubmitting ? (
                      <>Processando...</>
                    ) : (
                      <>
                        CONFIRMAR INSCRIÇÃO
                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>
                  <p className="text-center text-slate-400 text-xs mt-4">
                    Ao clicar em confirmar, você concorda com os termos de reserva citados.
                  </p>
                </div>
              </form>
            </div>
          </div>
        </div>
      </main>

      <footer className="bg-brand text-slate-200 py-12 px-4">
        <div className="max-w-5xl mx-auto text-center">
          <div className="flex justify-center items-center gap-8 mb-6">
            <img 
              src="https://i.ibb.co/W4KjH4CC/patitour-logoo.png" 
              alt="Patitour" 
              className="h-16 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="h-12 w-px bg-white/20" />
            <img 
              src="https://i.ibb.co/PprN7nP/patitour-2026-04-07-T134724-868.png" 
              alt="Universo Lúdico" 
              className="h-16 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <p className="text-sm font-medium">Tour Jurídico Brasília 2026 - Realização: Patitour e Universo Lúdico</p>
          
          <div className="mt-6 flex justify-center">
            <a 
              href="https://wa.me/5519997474575?text=Olá%20Pati!%20Estou%20preenchendo%20o%20formulário%20do%20Tour%20Jurídico%20Brasília%20da%20Estácio%20de%20Sá%20e%20preciso%20de%20ajuda."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-full text-sm font-bold transition-all shadow-lg hover:shadow-green-900/20 transform hover:-translate-y-0.5"
            >
              <MessageCircle className="w-4 h-4 fill-current" />
              Dúvidas / Não estou conseguindo preencher
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
