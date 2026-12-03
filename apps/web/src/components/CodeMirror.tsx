import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, highlightSpecialChars, rectangularSelection, crosshairCursor } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { xml } from '@codemirror/lang-xml';
import { cpp } from '@codemirror/lang-cpp';
import { StreamLanguage } from '@codemirror/language';
import { kotlin } from '@codemirror/legacy-modes/mode/clike';

const novaTheme = EditorView.theme({
  '&': { backgroundColor: '#0b0e13', color: '#e6e9ef', height: '100%', fontSize: '12px' },
  '.cm-content': { fontFamily: "'JetBrains Mono', ui-monospace, monospace", padding: '10px 0' },
  '.cm-gutters': { backgroundColor: '#0b0e13', color: '#4c5666', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'rgba(76,141,255,0.07)' },
  '.cm-activeLineGutter': { backgroundColor: 'rgba(76,141,255,0.07)', color: '#a7b1c2' },
  '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(76,141,255,0.3)' },
  '.cm-cursor': { borderLeftColor: '#4c8dff' },
  '.cm-scroller': { overflow: 'auto' },
  '.cm-foldPlaceholder': { backgroundColor: '#1c2129', border: '1px solid #2a313d', color: '#a7b1c2' },
}, { dark: true });

const novaHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: '#8ab4ff' },
  { tag: [tags.string, tags.special(tags.string)], color: '#a5e8b8' },
  { tag: [tags.number, tags.bool, tags.null], color: '#f6c177' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#5f6b7d', fontStyle: 'italic' },
  { tag: [tags.typeName, tags.className], color: '#7ee7d8' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#c4a7ff' },
  { tag: [tags.propertyName, tags.attributeName], color: '#9dc1ff' },
  { tag: [tags.tagName], color: '#ff9db1' },
  { tag: [tags.operator, tags.punctuation], color: '#93a1b5' },
  { tag: tags.variableName, color: '#e6e9ef' },
]);

function languageFor(path: string) {
  if (path.endsWith('.kt')) return StreamLanguage.define(kotlin);
  if (path.endsWith('.cpp') || path.endsWith('.h') || path.endsWith('.hpp')) return cpp();
  if (path.endsWith('.html')) return html();
  if (path.endsWith('.css')) return css();
  if (path.endsWith('.js')) return javascript();
  if (path.endsWith('.json')) return json();
  if (path.endsWith('.xml')) return xml();
  return [];
}

export function CodeMirror({
  value, path, readOnly = true, onChange,
}: { value: string; path: string; readOnly?: boolean; onChange?: (value: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!container.current) return;
    const view = new EditorView({
      parent: container.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          rectangularSelection(),
          crosshairCursor(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          syntaxHighlighting(novaHighlight),
          novaTheme,
          EditorView.lineWrapping,
          keymap.of([...defaultKeymap, ...historyKeymap, ...foldKeymap, ...searchKeymap, indentWithTab]),
          languageFor(path),
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current?.(update.state.doc.toString());
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (view.state.doc.toString() !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={container} className="code-editor" />;
}
