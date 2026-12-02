import { describe, it, expect, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useTextDraft } from "@/hooks/useTextDraft";

describe("useTextDraft", () => {
  beforeEach(() => localStorage.clear());

  it("guarda o que foi digitado e devolve ao montar de novo", () => {
    const a = renderHook(() => useTextDraft("nota-obra-1"));
    act(() => a.result.current[1]("vazamento no banheiro"));
    a.unmount();

    const b = renderHook(() => useTextDraft("nota-obra-1"));
    expect(b.result.current[0]).toBe("vazamento no banheiro");
  });

  it("clear apaga o rascunho; cada chave tem o seu", () => {
    const { result, rerender } = renderHook(({ k }) => useTextDraft(k), {
      initialProps: { k: "nota-obra-1" },
    });
    act(() => result.current[1]("texto da obra 1"));
    rerender({ k: "nota-obra-2" });
    expect(result.current[0]).toBe("");
    rerender({ k: "nota-obra-1" });
    expect(result.current[0]).toBe("texto da obra 1");
    act(() => result.current[2]());
    expect(localStorage.getItem("bwild-text-draft-nota-obra-1")).toBeNull();
  });

  it("sem chave não persiste nada", () => {
    const { result } = renderHook(() => useTextDraft(null));
    act(() => result.current[1]("abc"));
    expect(result.current[0]).toBe("abc");
    expect(localStorage.length).toBe(0);
  });
});
