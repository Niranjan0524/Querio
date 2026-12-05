"use client";

import { basicSetup, EditorView } from "codemirror";
import { sql, SQLite } from "@codemirror/lang-sql";
import { Compartment } from "@codemirror/state";
import { useEffect, useMemo, useRef } from "react";
import "./sql-code-editor.css";

interface SqlCodeEditorProps {
  value: string;
  schema: Record<string, string[]>;
  wrapLines: boolean;
  onChange: (value: string) => void;
  insertRequest?: { id: number; text: string } | null;
}

function sqlSupport(schema: Record<string, string[]>) {
  return sql({ dialect: SQLite, schema, upperCaseKeywords: true });
}

const editorTheme = EditorView.theme({
  "&": { height: "100%", minHeight: "inherit", color: "var(--ink)", backgroundColor: "var(--page)", fontSize: "14px" },
  ".cm-scroller": { overflow: "auto", fontFamily: "var(--font-geist-mono), ui-monospace, monospace", lineHeight: "1.8" },
  ".cm-content": { padding: "16px 18px", caretColor: "var(--accent)" },
  ".cm-gutters": { color: "var(--muted)", backgroundColor: "var(--page)", borderRight: "1px solid var(--line)" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "color-mix(in srgb, var(--surface-soft) 62%, transparent)" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)" },
  ".cm-selectionBackground": { backgroundColor: "color-mix(in srgb, var(--olive) 35%, transparent)" },
  ".cm-tooltip": { color: "var(--ink)", backgroundColor: "var(--surface)", border: "1px solid var(--line)", borderRadius: "7px", boxShadow: "var(--shadow)" },
  ".cm-tooltip-autocomplete ul li": { padding: "5px 9px" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": { color: "var(--ink)", backgroundColor: "var(--olive-soft)" },
  ".cm-completionLabel": { fontFamily: "var(--font-geist-mono), ui-monospace, monospace" },
  ".cm-completionDetail": { marginLeft: "9px", color: "var(--muted)", fontStyle: "normal" },
});

export function SqlCodeEditor({ value, schema, wrapLines, onChange, insertRequest = null }: SqlCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const sqlCompartment = useRef(new Compartment());
  const wrappingCompartment = useRef(new Compartment());
  const schemaForCompletion = useMemo(() => schema, [schema]);

  onChangeRef.current = onChange;

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({
      parent: hostRef.current,
      doc: value,
      extensions: [
        basicSetup,
        sqlCompartment.current.of(sqlSupport(schemaForCompletion)),
        wrappingCompartment.current.of(wrapLines ? EditorView.lineWrapping : []),
        editorTheme,
        EditorView.contentAttributes.of({
          "aria-label": "Your SQL query",
          "aria-labelledby": "sql-query-label",
          "aria-describedby": "sql-helper",
          autocapitalize: "off",
          autocomplete: "off",
          autocorrect: "off",
          spellcheck: "false",
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
        }),
      ],
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !insertRequest) return;
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: insertRequest.text },
      selection: { anchor: from + insertRequest.text.length },
      scrollIntoView: true,
    });
    view.focus();
  }, [insertRequest]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: sqlCompartment.current.reconfigure(sqlSupport(schemaForCompletion)),
    });
  }, [schemaForCompletion]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: wrappingCompartment.current.reconfigure(wrapLines ? EditorView.lineWrapping : []),
    });
  }, [wrapLines]);

  return <div className="sql-editor sql-code-editor" ref={hostRef} />;
}
