/**
 * Utilitários de data seguros contra deslocamento de fuso horário (UTC vs horário local do Brasil).
 *
 * Em JavaScript, `new Date("YYYY-MM-DD")` interpreta a string como meia-noite UTC, o que no Brasil
 * (UTC-3) vira 21:00 do dia anterior ao chamar `.toLocaleDateString('pt-BR')`. Além disso,
 * `new Date().toISOString().slice(0, 10)` passa para o dia seguinte após as 21:00 no Brasil.
 * Estas funções preservam sempre a data de calendário exata escolhida pelo usuário.
 */

const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BR_DATE_ONLY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** Retorna a data local atual (ou de um Date informado) no formato "YYYY-MM-DD". */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Converte "YYYY-MM-DD" ou "DD/MM/AAAA" em Date local às 00:00 (sem deslocamento UTC). */
export function parseLocalDate(value?: string | null): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = ISO_DATE_ONLY_RE.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dt = new Date(year, month, day);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const brMatch = BR_DATE_ONLY_RE.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]) - 1;
    const year = Number(brMatch[3]);
    const dt = new Date(year, month, day);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(trimmed);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/**
 * Compara duas datas em ordem cronológica crescente (dia 1, 2, 3, 4...).
 * Datas vazias ou inválidas ficam no final da lista.
 * Em caso de mesma data, usa tieA/tieB (ex: criadoEm ou id) para desempate estável.
 */
export function compareDatesAsc(
  dateA?: string | null,
  dateB?: string | null,
  tieA?: string | null,
  tieB?: string | null
): number {
  const timeA = parseLocalDate(dateA)?.getTime() ?? Number.POSITIVE_INFINITY;
  const timeB = parseLocalDate(dateB)?.getTime() ?? Number.POSITIVE_INFINITY;
  if (timeA !== timeB) {
    return timeA - timeB;
  }
  return (tieA || '').localeCompare(tieB || '');
}

/** Formata data ("YYYY-MM-DD" ou ISO completo) em "DD/MM/AAAA" preservando o dia exato. */
export function formatDateBR(value?: string | null, fallback = '-'): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  const match = ISO_DATE_ONLY_RE.exec(trimmed);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return fallback;
  return dt.toLocaleDateString('pt-BR');
}

/** Formata timestamp ISO em data e hora local ("DD/MM/AAAA, HH:MM:SS"). */
export function formatDateTimeBR(value?: string | null, fallback = '-'): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  const match = ISO_DATE_ONLY_RE.exec(trimmed);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const dt = new Date(trimmed);
  if (Number.isNaN(dt.getTime())) return fallback;
  return dt.toLocaleString('pt-BR');
}
