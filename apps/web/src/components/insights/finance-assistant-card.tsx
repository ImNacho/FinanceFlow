'use client';

import React, { useState } from 'react';
import { MessageCircle, Send, ShieldCheck, Sparkles } from 'lucide-react';
import {
  answerFinancialQuestion,
  formatCOP,
  suggestCategoryWithPrivacy,
  type AssistantAnswer,
  type AssistantContext,
} from '@financeflow/core';

export interface FinanceAssistantCardProps {
  context: AssistantContext;
  embedded?: boolean;
}

const QUICK_PROMPTS = [
  '¿Cuánto gasté en comida este mes?',
  '¿En qué gasté más?',
  '¿Cuánto puedo gastar?',
  '¿Cuándo es mi próxima quincena?',
  '¿Qué pagos fijos tengo pendientes?',
  '¿Cuánto debo?',
];

/**
 * Asistente conversacional local + sugeridor inteligente de categorías con privacidad (Roadmap #7 y #8):
 * - Procesa preguntas localmente sobre tus datos (cero envío de números de cuenta).
 * - Sugeridor de categoría activable solo con consentimiento explícito del usuario.
 */
export function FinanceAssistantCard({ context, embedded = false }: FinanceAssistantCardProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [aiConsent, setAiConsent] = useState(false);
  const [sampleMerchant, setSampleMerchant] = useState('');

  const ask = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    setAnswer(answerFinancialQuestion(trimmed, context));
  };

  const suggestion = aiConsent ? suggestCategoryWithPrivacy(sampleMerchant, true) : null;

  return (
    <section
      className={
        embedded
          ? 'space-y-4'
          : 'rounded-[32px] bg-rose-card border border-rose-subtle p-6 space-y-5'
      }
    >
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-violet-500" aria-hidden="true" />
              <span>Pregúntale a tus finanzas</span>
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Respuestas al instante usando solo tus movimientos, sin compartir números de cuenta.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-[10px] font-bold">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% privado
          </span>
        </div>
      )}

      {/* Preguntas rápidas */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => ask(prompt)}
            className="spring-interactive min-h-[36px] px-3 rounded-full surface-sunken border border-hairline hover:border-violet-400 text-xs font-medium text-zinc-800 dark:text-zinc-200"
          >
            {prompt}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ej: ¿cuánto gasté en transporte este mes?"
          aria-label="Haz una pregunta sobre tus finanzas"
          className="flex-1 min-h-[46px] px-4 rounded-2xl surface-sunken border border-hairline text-sm text-zinc-950 dark:text-zinc-50 focus:outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          aria-label="Consultar asistente"
          className="spring-interactive min-h-[46px] px-4 rounded-2xl bg-brand-red text-white shadow-brand-red text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>Preguntar</span>
        </button>
      </form>

      {answer && (
        <div role="status" className="ff-tile-violet rounded-2xl p-4 space-y-1 animate-apple-view">
          <p className="text-xs font-bold text-violet-900 dark:text-violet-200">{answer.headline}</p>
          {typeof answer.amountMinor === 'number' && (
            <p className="text-2xl font-mono font-extrabold text-zinc-950 dark:text-white">
              {formatCOP(answer.amountMinor)}
            </p>
          )}
          <p className="text-xs text-zinc-700 dark:text-zinc-300">{answer.detail}</p>
        </div>
      )}

      {/* Sugeridor de categorías con consentimiento explícito */}
      <div className="pt-4 border-t border-hairline space-y-3">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={aiConsent}
            onChange={(e) => setAiConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[#e11d48]"
          />
          <span className="text-xs text-zinc-700 dark:text-zinc-300">
            <strong className="font-semibold text-zinc-950 dark:text-zinc-50">
              Activar sugerencia inteligente de categoría:
            </strong>{' '}
            analiza solo el nombre del comercio (los números de cuenta o tarjeta se eliminan automáticamente).
          </span>
        </label>

        {aiConsent && (
          <div className="space-y-2 animate-apple-view">
            <input
              type="text"
              value={sampleMerchant}
              onChange={(e) => setSampleMerchant(e.target.value)}
              placeholder="Prueba escribir un comercio (ej: RAPPI 458291 BOGOTA o EPM MEDELLIN)"
              aria-label="Descripción del comercio para sugerir categoría"
              className="w-full min-h-[42px] px-3.5 rounded-xl surface-sunken border border-hairline text-xs text-zinc-950 dark:text-zinc-50"
            />
            {suggestion && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Categoría sugerida: {suggestion.categoryName}
                </span>
                <span className="text-[11px] text-zinc-600 dark:text-zinc-400">
                  Texto limpio: <span className="font-mono">{suggestion.sanitizedInput}</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
