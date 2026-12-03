import { useRef, useState } from 'react';
import { createComponentNode } from '@nova/core';
import { Icon } from '../lib/icons';
import { useToast } from '../components/ui';
import { assetUrl } from '../lib/api';
import { useEditor } from '../store/editor';

export function AssetsPanel() {
  const assets = useEditor((state) => state.assets);
  const projectId = useEditor((state) => state.projectId);
  const uploadAsset = useEditor((state) => state.uploadAsset);
  const removeAsset = useEditor((state) => state.removeAsset);
  const insertNodes = useEditor((state) => state.insertNodes);
  const capabilities = useEditor((state) => state.capabilities);
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        if (file.size > 8 * 1024 * 1024) {
          toast.push(`${file.name} is larger than 8 MB`, 'error');
          continue;
        }
        await uploadAsset(file);
      }
      toast.push('Assets uploaded', 'success');
    } catch {
      toast.push('Upload failed', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const insert = (assetId: string, name: string) => {
    const node = createComponentNode('image', { name });
    node.props = { ...node.props, src: `asset:${assetId}`, fit: 'cover', alt: name };
    insertNodes([node]);
  };

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div className="row" style={{ padding: '6px 8px', borderBottom: '1px solid var(--outline)' }}>
        <span className="label grow">Assets · {assets.length}</span>
        <button type="button" className="icon-btn sm" title="Upload asset" disabled={!capabilities.edit || uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name="upload" size={14} />}
        </button>
        <input ref={inputRef} type="file" multiple hidden accept="image/*,.svg,.ttf,.otf,.woff,.woff2,.json" onChange={(event) => void upload(event.target.files)} />
      </div>
      <div className="panel-body" style={{ overflow: 'auto', gap: 8 }}>
        {assets.length === 0 ? (
          <div className="col" style={{ gap: 10, padding: '18px 4px', textAlign: 'center' }}>
            <span className="icon-btn lg" style={{ margin: '0 auto', background: 'var(--surface-2)' }}><Icon name="image" size={18} /></span>
            <span className="small subtle">No assets yet. Upload images, fonts or JSON and reference them from any element.</span>
            <button type="button" className="btn btn-outlined btn-sm" disabled={!capabilities.edit} onClick={() => inputRef.current?.click()}>
              <Icon name="upload" size={13} /> Upload files
            </button>
          </div>
        ) : assets.map((asset) => (
          <div key={asset.id} className="row" style={{ gap: 8, padding: 6, borderRadius: 9, border: '1px solid var(--outline)', background: 'var(--surface-1)' }}>
            <span style={{ width: 38, height: 38, borderRadius: 8, overflow: 'hidden', background: 'var(--surface-3)', flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {asset.mime.startsWith('image/') && projectId
                ? <img src={assetUrl(projectId, asset.id)} alt={asset.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <Icon name="file" size={15} />}
            </span>
            <span className="col" style={{ gap: 1, minWidth: 0, flex: 1 }}>
              <span className="tiny strong truncate">{asset.name}</span>
              <span className="tiny subtle">{(asset.size / 1024).toFixed(1)} KB · {asset.mime}</span>
            </span>
            <button type="button" className="icon-btn sm" title="Insert image" onClick={() => insert(asset.id, asset.name)}><Icon name="plus" size={12} /></button>
            <button type="button" className="icon-btn sm" title="Copy reference" onClick={() => { void navigator.clipboard.writeText(`asset:${asset.id}`); toast.push('Reference copied'); }}><Icon name="copy" size={12} /></button>
            <button type="button" className="icon-btn sm" title="Delete asset" disabled={!capabilities.edit} onClick={() => void removeAsset(asset.id)}><Icon name="trash" size={12} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}
