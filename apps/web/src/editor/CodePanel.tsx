import { useMemo, useState } from 'react';
import {
  ADAPTER_LIST, auditDocument, draftReplaceDoc, exportWarnings, generateCode, getActiveScreen, normalizeDocument,
  renderScreenMarkup, validateDocument, type FormatId,
} from '@nova/core';
import { Icon } from '../lib/icons';
import { Button, Callout, Select, useToast } from '../components/ui';
import { CodeMirror } from '../components/CodeMirror';
import { useEditor } from '../store/editor';

export function CodePanel() {
  const doc = useEditor((state) => state.doc);
  const codeFormat = useEditor((state) => state.codeFormat);
  const setCodeFormat = useEditor((state) => state.setCodeFormat);
  const dispatch = useEditor((state) => state.dispatch);
  const capabilities = useEditor((state) => state.capabilities);
  const toast = useToast();
  const [fileIndex, setFileIndex] = useState(0);
  const [split, setSplit] = useState(true);
  const [editingJson, setEditingJson] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonErrors, setJsonErrors] = useState<string[]>([]);

  const files = useMemo(() => {
    if (!doc) return [];
    try {
      return generateCode(doc, codeFormat);
    } catch (error) {
      return [{ path: 'error.txt', content: `Code generation failed: ${(error as Error).message}` }];
    }
  }, [doc, codeFormat]);

  const warnings = useMemo(() => (doc ? exportWarnings(doc, codeFormat) : []), [doc, codeFormat]);
  const file = files[Math.min(fileIndex, Math.max(0, files.length - 1))];
  const content = file ? (typeof file.content === 'string' ? file.content : '<binary>') : '';
  const isJson = file?.path.endsWith('.json') ?? false;

  if (!doc) return null;
  const screen = getActiveScreen(doc);
  const previewMarkup = renderScreenMarkup(screen, doc.tokens, { mode: 'editor', width: screen.width, height: screen.height });
  const adapter = ADAPTER_LIST.find((entry) => entry.id === codeFormat);

  const copy = async () => {
    await navigator.clipboard.writeText(content);
    toast.push('Copied to clipboard', 'success');
  };

  const download = () => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.path.split('/').pop() ?? 'file.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const startJsonEdit = () => {
    setJsonDraft(JSON.stringify(doc, null, 2));
    setEditingJson(true);
    setJsonErrors([]);
    const index = files.findIndex((entry) => entry.path.endsWith('ui_document.json'));
    if (index >= 0) setFileIndex(index);
  };

  const applyJson = () => {
    try {
      const parsed = JSON.parse(jsonDraft);
      const result = validateDocument(parsed);
      const errors = result.issues.filter((issue) => issue.level === 'error').map((issue) => issue.message);
      if (!result.doc || errors.length) {
        setJsonErrors(errors.length ? errors : ['The document could not be normalized.']);
        return;
      }
      const extra = auditDocument(result.doc).filter((issue) => issue.level === 'error').map((issue) => issue.message);
      if (extra.length) {
        setJsonErrors(extra);
        return;
      }
      dispatch('Replace document from JSON', [draftReplaceDoc(normalizeDocument(result.doc))]);
      setEditingJson(false);
      setJsonErrors([]);
      toast.push('Document replaced from JSON', 'success');
    } catch (error) {
      setJsonErrors([(error as Error).message]);
    }
  };

  return (
    <div className="code-panel">
      <div className="code-toolbar">
        <Select
          value={codeFormat}
          onChange={(value) => { setCodeFormat(value as FormatId); setFileIndex(0); setEditingJson(false); }}
          options={ADAPTER_LIST.map((entry) => ({ value: entry.id, label: entry.label }))}
          className="input-sm"
        />
        <span className="chip">{files.length} files</span>
        <span className={`chip ${adapter?.renderer === 'native' ? 'success' : 'warning'}`}>{adapter?.renderer === 'native' ? 'Native renderer' : 'Compatibility renderer'}</span>
        <span className="spacer" />
        <button type="button" className={`btn btn-sm ${split ? 'btn-tonal' : 'btn-ghost'}`} onClick={() => setSplit(!split)}><Icon name="layout-panel-top" size={13} /> Split</button>
        {isJson ? (
          editingJson
            ? <Button size="sm" variant="primary" icon="check" onClick={applyJson}>Apply JSON</Button>
            : <Button size="sm" variant="outlined" icon="code" onClick={startJsonEdit} disabled={!capabilities.edit}>Edit JSON</Button>
        ) : null}
        <Button size="sm" variant="ghost" icon="copy" onClick={() => void copy()}>Copy</Button>
        <Button size="sm" variant="ghost" icon="download" onClick={download}>Download</Button>
      </div>

      {warnings.length ? (
        <div className="warn-list" style={{ padding: '8px 12px', borderBottom: '1px solid var(--outline)' }}>
          {warnings.slice(0, 3).map((warning, index) => (
            <div key={index} className={`warn-item ${warning.level === 'info' ? 'info' : ''}`}>
              <Icon name={warning.level === 'info' ? 'info' : 'triangle'} size={13} style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span>{warning.message}</span>
            </div>
          ))}
        </div>
      ) : null}

      {jsonErrors.length ? (
        <div style={{ padding: '8px 12px' }}>
          <Callout tone="danger" icon="x">
            <div className="col" style={{ gap: 4 }}>
              {jsonErrors.slice(0, 6).map((error, index) => <span key={index} className="tiny">{error}</span>)}
            </div>
          </Callout>
        </div>
      ) : null}

      <div className="split-code" style={split ? undefined : { gridTemplateColumns: '1fr' }}>
        {split ? (
          <div className="canvas-wrap" style={{ borderRight: '1px solid var(--outline)' }}>
            <div className="canvas-grid" />
            <div style={{ transform: 'scale(0.62)', transformOrigin: 'center center', pointerEvents: 'none' }}>
              <div className="device-frame editing" style={{ padding: 0 }}>
                <div className="canvas-screen" style={{ width: screen.width, height: screen.height }} dangerouslySetInnerHTML={{ __html: previewMarkup }} />
              </div>
            </div>
            <div className="canvas-hud"><Icon name="eye" size={12} /> Live document preview</div>
          </div>
        ) : null}
        <div className="col" style={{ gap: 0, minHeight: 0 }}>
          <div className="code-tabs">
            {files.map((entry, index) => (
              <button key={entry.path} type="button" data-active={index === Math.min(fileIndex, files.length - 1)} onClick={() => setFileIndex(index)}>
                <Icon name={entry.path.endsWith('.json') ? 'file' : entry.path.endsWith('.kt') ? 'code' : entry.path.endsWith('.html') ? 'code' : entry.path.endsWith('.xml') ? 'file' : 'file'} size={11} />
                {entry.path}
              </button>
            ))}
          </div>
          <div className="code-note">
            <Icon name="lock" size={12} />
            {editingJson
              ? 'Editing the canonical JSON. Applying replaces the document; every open collaborator receives the new snapshot.'
              : 'Generated code is read-only. Edit the visual document or switch to JSON to author the source directly.'}
          </div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <CodeMirror
              key={`${codeFormat}-${file?.path}-${editingJson}`}
              value={editingJson ? jsonDraft : content}
              path={editingJson ? 'document.json' : file?.path ?? 'file.txt'}
              readOnly={!editingJson}
              onChange={editingJson ? setJsonDraft : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
