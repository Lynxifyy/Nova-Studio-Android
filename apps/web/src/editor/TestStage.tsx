import { useEffect, useMemo, useRef, useState } from 'react';
import { DEVICE_PRESETS, buildStandaloneHtml } from '@nova/core';
import { Icon } from '../lib/icons';
import { Button, Select, Switch } from '../components/ui';
import { useEditor } from '../store/editor';
import { useDeviceSize } from './PreviewStage';

export function TestStage() {
  const doc = useEditor((state) => state.doc);
  const device = useEditor((state) => state.previewDevice);
  const orientation = useEditor((state) => state.previewOrientation);
  const setDevice = useEditor((state) => state.setPreviewDevice);
  const setMode = useEditor((state) => state.setMode);
  const screenId = useEditor((state) => state.activeScreenId);
  const [runKey, setRunKey] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [showLog, setShowLog] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);
  const size = useDeviceSize(device, orientation);

  const html = useMemo(() => {
    if (!doc) return '';
    return buildStandaloneHtml({
      doc,
      screenId,
      width: size.width,
      height: size.height,
      mode: 'test',
      includeAllScreens: true,
      title: `${doc.name} · test`,
    });
  }, [doc, screenId, size.width, size.height, runKey]);

  useEffect(() => {
    const update = () => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      setFitScale(Math.max(0.2, Math.min(1, (rect.width - 80) / size.width, (rect.height - 80) / size.height)));
    };
    update();
    const observer = new ResizeObserver(update);
    if (viewportRef.current) observer.observe(viewportRef.current);
    return () => observer.disconnect();
  }, [size.width, size.height]);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'nova:navigate' && typeof event.data.screenId === 'string') {
        const target = doc?.screens.find((screen) => screen.id === event.data.screenId);
        setLog((current) => [`Navigated to ${target?.name ?? event.data.screenId}`, ...current].slice(0, 8));
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [doc]);

  const restart = () => {
    setRunKey((value) => value + 1);
    setLog([]);
  };

  return (
    <div className="preview-stage">
      <div className="preview-bar">
        <span className="chip success"><Icon name="play" size={12} /> Interactive runtime</span>
        <span className="tiny subtle">HTML/CSS simulation of your design — native Compose/Android behavior is approximated.</span>
        <span className="spacer" />
        <div style={{ width: 220 }}>
          <Select
            value={device.presetId}
            onChange={(value) => {
              const preset = DEVICE_PRESETS.find((entry) => entry.presetId === value);
              if (preset) setDevice({ ...preset });
            }}
            options={DEVICE_PRESETS.map((preset) => ({ value: preset.presetId, label: `${preset.name} · ${preset.width}×${preset.height}` }))}
          />
        </div>
        <Switch checked={showLog} onChange={setShowLog} label="Log" />
        <Button size="sm" variant="outlined" icon="rotate-ccw" onClick={restart}>Restart</Button>
        <Button size="sm" variant="primary" icon="code" onClick={() => setMode('design')}>Back to editing</Button>
      </div>
      <div className="preview-viewport" ref={viewportRef} style={{ gap: 16 }}>
        <div className="preview-frame neon" style={{ width: size.width * fitScale, height: size.height * fitScale }}>
          <iframe
            key={runKey}
            title="Interactive test"
            srcDoc={html}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            style={{ width: size.width, height: size.height, transform: `scale(${fitScale})`, transformOrigin: 'top left', borderRadius: 24, border: '1px solid rgba(255,255,255,0.12)' }}
          />
          <span className="preview-meta">Test runtime · {size.width}×{size.height} · clicks, toggles, inputs and navigation are live</span>
        </div>
        {showLog ? (
          <div className="col" style={{ width: 240, gap: 6, alignSelf: 'flex-start', padding: 12, borderRadius: 12, background: 'var(--surface-1)', border: '1px solid var(--outline)' }}>
            <span className="label">Interaction log</span>
            {log.length === 0 ? <span className="tiny subtle">Interact with the preview to see events.</span> : log.map((entry, index) => (
              <span key={`${entry}-${index}`} className="tiny mono subtle">{entry}</span>
            ))}
            <span className="tiny subtle" style={{ marginTop: 6 }}>Custom scripts run in the sandboxed iframe only.</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
