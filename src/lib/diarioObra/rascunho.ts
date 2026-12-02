/**
 * Rascunho do Diário de Obra no aparelho.
 *
 * O relato é preenchido em campo, no celular, e só ia para a fila offline ao
 * tocar em Enviar: se o navegador fechasse a aba no meio (falta de memória,
 * ligação, troca de app), tudo o que foi escrito se perdia. Aqui o estado do
 * relato é gravado no localStorage a cada mudança e devolvido ao reabrir.
 *
 * As fotos não entram: são arquivos em memória. Ao recuperar um rascunho, as
 * etapas/divergências voltam sem foto e a pessoa só precisa fotografar de novo.
 */
import type { DiarioState } from "./regras";

const PREFIXO = "bwild-draft-diario-";
const VERSAO = 1;

interface RascunhoSalvo {
  v: number;
  /** yyyy-mm-dd em que foi salvo — rascunho de outro dia é descartado. */
  dia: string;
  state: DiarioState;
}

const chave = (userId: string) => `${PREFIXO}${userId}`;

/** Só vale guardar depois que a pessoa escolheu a obra e antes de enviar. */
export function valeGuardar(state: DiarioState): boolean {
  return !!state.obraId && state.tela !== "ok";
}

export function salvarRascunho(userId: string | undefined, state: DiarioState, hoje: string): void {
  if (!userId) return;
  try {
    if (!valeGuardar(state)) {
      localStorage.removeItem(chave(userId));
      return;
    }
    const salvo: RascunhoSalvo = { v: VERSAO, dia: hoje, state };
    localStorage.setItem(chave(userId), JSON.stringify(salvo));
  } catch {
    // armazenamento cheio ou indisponível: segue sem rascunho
  }
}

export function limparRascunho(userId: string | undefined): void {
  if (!userId) return;
  try {
    localStorage.removeItem(chave(userId));
  } catch {
    // ignora
  }
}

/**
 * Devolve o relato em andamento salvo hoje neste aparelho, ou null.
 * As fotos são zeradas (os arquivos não sobrevivem ao fechamento da aba).
 */
export function lerRascunho(userId: string | undefined, hoje: string): DiarioState | null {
  if (!userId) return null;
  try {
    const raw = localStorage.getItem(chave(userId));
    if (!raw) return null;
    const salvo = JSON.parse(raw) as Partial<RascunhoSalvo>;
    const s = salvo.state;
    if (salvo.v !== VERSAO || salvo.dia !== hoje || !s || !valeGuardar(s)) {
      localStorage.removeItem(chave(userId));
      return null;
    }
    return {
      ...s,
      modal: false,
      etapas: Object.fromEntries(
        Object.entries(s.etapas ?? {}).map(([id, e]) => [id, { ...e, fotoId: null }]),
      ),
      materiais: (s.materiais ?? []).map((m) => ({ ...m, fotoId: null })),
    };
  } catch {
    return null;
  }
}

/** True se o rascunho recuperado tinha fotos que precisam ser tiradas de novo. */
export function rascunhoTinhaFotos(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    const raw = localStorage.getItem(chave(userId));
    if (!raw) return false;
    const s = (JSON.parse(raw) as Partial<RascunhoSalvo>).state;
    if (!s) return false;
    return (
      Object.values(s.etapas ?? {}).some((e) => !!e.fotoId) ||
      (s.materiais ?? []).some((m) => !!m.fotoId)
    );
  } catch {
    return false;
  }
}
