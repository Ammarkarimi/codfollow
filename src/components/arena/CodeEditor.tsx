"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, indentUnit, syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { indentWithTab } from "@codemirror/commands";
import { Compartment, EditorState, Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { oneDarkHighlightStyle } from "@codemirror/theme-one-dark";
import type { ArenaLanguage } from "@/lib/arena/types";

const LANG_EXT: Record<ArenaLanguage, () => Extension> = {
  javascript: () => javascript(),
  python: () => python(),
  cpp: () => cpp(),
  java: () => java(),
};

const INDENT: Record<ArenaLanguage, string> = { javascript: "  ", python: "    ", cpp: "    ", java: "    " };

/** CodeMirror's default light colours, with the few that miss 4.5:1 on white (regex, escapes, invalid, types) darkened. */
const DARKER: Record<string, string> = { "#e40": "#b83300", "#f00": "#c00", "#085": "#06703f" };
const lightHighlightStyle = HighlightStyle.define(defaultHighlightStyle.specs.map((s) => (s.color && DARKER[s.color] ? { ...s, color: DARKER[s.color] } : s)));

/** Chrome follows the app's CSS variables; only the syntax colours differ between light and dark. */
function themeFor(dark: boolean): Extension {
  return [
    EditorView.theme(
      {
        "&": { backgroundColor: "var(--surface)", color: "var(--text)", fontSize: "13px", height: "100%" },
        ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: "1.55" },
        ".cm-content": { caretColor: "var(--accent)" },
        ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)" },
        "&.cm-focused": { outline: "none" },
        ".cm-gutters": { backgroundColor: "var(--surface-2)", color: "var(--text-3)", borderRight: "1px solid var(--border)" },
        ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--accent-soft) 45%, transparent)" },
        ".cm-activeLineGutter": { backgroundColor: "var(--accent-soft)", color: "var(--text)" },
        "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
          backgroundColor: "color-mix(in srgb, var(--accent) 28%, transparent)",
        },
        ".cm-matchingBracket": { backgroundColor: "var(--accent-soft)", outline: "1px solid var(--accent)" },
        ".cm-tooltip": { backgroundColor: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" },
        ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--accent-soft)", color: "var(--text)" },
        ".cm-panels": { backgroundColor: "var(--surface-2)", color: "var(--text)" },
        ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--warning) 35%, transparent)" },
        ".cm-foldPlaceholder": { backgroundColor: "var(--surface-2)", border: "1px solid var(--border)", color: "var(--text-2)" },
      },
      { dark },
    ),
    // basicSetup registers defaultHighlightStyle as a fallback; a non-fallback style overrides it.
    syntaxHighlighting(dark ? oneDarkHighlightStyle : lightHighlightStyle),
  ];
}

const isDark = () => typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";

export interface CodeEditorProps {
  value: string;
  language: ArenaLanguage;
  onChange: (code: string) => void;
  /** Ctrl/Cmd+Enter */
  onRun?: () => void;
  /** Ctrl/Cmd+Shift+Enter */
  onSubmit?: () => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * CodeMirror 6 editor. `value` is treated as the source of truth only when it differs from what the
 * editor last emitted (e.g. switching language or loading an old submission); typing never re-renders it.
 */
export function CodeEditor({ value, language, onChange, onRun, onSubmit, className = "", ariaLabel = "Code editor" }: CodeEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const lastEmitted = useRef(value);
  const handlers = useRef({ onChange, onRun, onSubmit });
  useLayoutEffect(() => {
    handlers.current = { onChange, onRun, onSubmit };
  });
  const langComp = useRef(new Compartment());
  const themeComp = useRef(new Compartment());

  useEffect(() => {
    if (!host.current) return;
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          Prec.highest(
            keymap.of([
              { key: "Mod-Enter", run: () => (handlers.current.onRun?.(), true) },
              { key: "Mod-Shift-Enter", run: () => (handlers.current.onSubmit?.(), true) },
            ]),
          ),
          basicSetup,
          // Wrap long lines: no sideways scrolling on phones, and no keyboard-unreachable scroll region.
          EditorView.lineWrapping,
          keymap.of([indentWithTab]),
          langComp.current.of([LANG_EXT[language](), indentUnit.of(INDENT[language])]),
          themeComp.current.of(themeFor(isDark())),
          EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return;
            const code = u.state.doc.toString();
            lastEmitted.current = code;
            handlers.current.onChange(code);
          }),
        ],
      }),
    });
    view.current = v;
    const obs = new MutationObserver(() => v.dispatch({ effects: themeComp.current.reconfigure(themeFor(isDark())) }));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      obs.disconnect();
      v.destroy();
      view.current = null;
    };
    // The editor is created once; later prop changes are applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: langComp.current.reconfigure([LANG_EXT[language](), indentUnit.of(INDENT[language])]) });
  }, [language]);

  useEffect(() => {
    const v = view.current;
    if (!v || value === lastEmitted.current) return;
    lastEmitted.current = value;
    v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className={`min-h-0 overflow-hidden ${className}`} />;
}
