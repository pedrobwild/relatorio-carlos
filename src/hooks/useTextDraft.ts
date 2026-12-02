import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "bwild-text-draft-";

/**
 * Texto de uma caixa de escrita que sobrevive ao fechamento da página.
 *
 * Para campos curtos de "escreve e envia" (observação interna, comentário):
 * o que a pessoa digita é gravado no localStorage na hora e volta ao reabrir
 * a tela — como o rascunho de uma conversa. Chame `clear()` só depois que o
 * envio der certo.
 *
 * `key` nulo/indefinido desliga a persistência (ex.: registro ainda sem id).
 */
export function useTextDraft(
  key: string | null | undefined,
): [string, (value: string) => void, () => void] {
  const storageKey = key ? `${PREFIX}${key}` : null;
  const read = (k: string | null) => {
    if (!k) return "";
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  };
  const [value, setValueState] = useState(() => read(storageKey));

  // Trocou de registro (outra obra, outra atividade): carrega o rascunho dele.
  const lastKey = useRef(storageKey);
  useEffect(() => {
    if (lastKey.current === storageKey) return;
    lastKey.current = storageKey;
    setValueState(read(storageKey));
  }, [storageKey]);

  const setValue = useCallback(
    (next: string) => {
      setValueState(next);
      if (!storageKey) return;
      try {
        if (next) localStorage.setItem(storageKey, next);
        else localStorage.removeItem(storageKey);
      } catch {
        // armazenamento cheio ou indisponível: segue só em memória
      }
    },
    [storageKey],
  );

  const clear = useCallback(() => setValue(""), [setValue]);

  return [value, setValue, clear];
}
