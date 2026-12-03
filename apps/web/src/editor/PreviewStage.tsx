import { useEffect, useMemo, useRef, useState } from 'react';
import { DEVICE_PRESETS, buildStandaloneHtml, type DeviceSpec } from '@nova/core';
import { Icon } from '../lib/icons';
import { Segmented, Select, Switch, TextInput } from '../components/ui';
import { useEditor } from '../store/editor';

type Category = 'phone' | 'tablet' | 'custom';

export function useDeviceSize(device: DeviceSpec, orientation: 'portrait' | 'landscape') {
  return orientation === 'landscape'
    ? { width: device.height, height: device.width }
    : { width: device.width, height: device.height };
}

export function DeviceControls({ compact = false }: { compact?: boolean }) {
  const device = useEditor((state) => state.previewDevice);
  const orientation = useEditor((state) => state.previewOrientation);
  const setDevice = useEditor((state) => state.setPreviewDevice);
  const setOrientation = useEditor((state) => state.setPreviewOrientation);
  const safeArea = useEditor((state) => state.previewSafeArea);
  const setSafeArea = useEditor((state) => state.setPreviewSafeArea);
  const [category, setCategory] = useState<Category>((device.category as Category) ?? 'phone');

  const presets = DEVICE_PRESETS.filter((preset) => preset.category === category);
  const size = useDeviceSize(device, orientation);

  const patch = (values: Partial<DeviceSpec>) => setDevice({ ...device, ...values, category: category === 'custom' ? 'custom' : category });

  return (
    <div className="col" style={{ gap: 10 }}>
      <Segmented
        value={category}
        onChange={(value) => {
          setCategory(value);
          const first = DEVICE_PRESETS.find((preset) => preset.category === value);
          if (first) setDevice({ ...first });
        }}
        options={[
          { value: 'phone', label: 'Phone', icon: 'smartphone' },
          { value: 'tablet', label: 'Tablet', icon: 'tablet' },
          { value: 'custom', label: 'Custom', icon: 'settings' },
        ]}
      />

      {category !== 'custom' ? (
        <Select
          value={device.presetId}
          onChange={(value) => {
            const preset = DEVICE_PRESETS.find((entry) => entry.presetId === value);
            if (preset) setDevice({ ...preset });
          }}
          options={presets.map((preset) => ({ value: preset.presetId, label: `${preset.name} · ${preset.width}×${preset.height}` }))}
        />
      ) : (
        <div className="field-grid">
          <label className="field"><span>Width</span><TextInput className="input-sm input-mono" type="number" value={device.width} onChange={(event) => patch({ width: Math.max(120, Math.min(4000, Number(event.target.value) || 1)) })} /></label>
          <label className="field"><span>Height</span><TextInput className="input-sm input-mono" type="number" value={device.height} onChange={(event) => patch({ height: Math.max(120, Math.min(4000, Number(event.target.value) || 1)) })} /></label>
          <label className="field"><span>DPI</span><TextInput className="input-sm input-mono" type="number" value={device.dpi} onChange={(event) => patch({ dpi: Number(event.target.value) || 160 })} /></label>
          <label className="field"><span>Pixel ratio</span><TextInput className="input-sm input-mono" type="number" step={0.25} value={device.pixelRatio} onChange={(event) => patch({ pixelRatio: Number(event.target.value) || 1 })} /></label>
          <label className="field"><span>Safe top</span><TextInput className="input-sm input-mono" type="number" value={device.safeArea.top} onChange={(event) => patch({ safeArea: { ...device.safeArea, top: Number(event.target.value) || 0 } })} /></label>
          <label className="field"><span>Safe bottom</span><TextInput className="input-sm input-mono" type="number" value={device.safeArea.bottom} onChange={(event) => patch({ safeArea: { ...device.safeArea, bottom: Number(event.target.value) || 0 } })} /></label>
        </div>
      )}

      <div className="row" style={{ gap: 6 }}>
        <Segmented
          value={orientation}
          onChange={(value) => setOrientation(value)}
          options={[{ value: 'portrait', label: 'Portrait', icon: 'smartphone' }, { value: 'landscape', label: 'Landscape', icon: 'tablet' }]}
        />
        <span className="spacer" />
        <span className="mono tiny subtle">{size.width}×{size.height} · {device.dpi}dpi</span>
      </div>

      {!compact ? (
        <>
          <Switch checked={safeArea} onChange={setSafeArea} label="Show safe-area insets" />
          <label className="field">
            <span>Display scale · {Math.round((device.displayScale ?? 1) * 100)}%</span>
            <input className="slider" type="range" min={0.4} max={1.4} step={0.05} value={device.displayScale ?? 1} onChange={(event) => patch({ displayScale: Number(event.target.value) })} />
          </label>
        </>
      ) : null}
    </div>
  );
}

export function PreviewStage() {
  const doc = useEditor((state) => state.doc);
  const device = useEditor((state) => state.previewDevice);
  const orientation = useEditor((state) => state.previewOrientation);
  const safeArea = useEditor((state) => state.previewSafeArea);
  const screenId = useEditor((state) => state.activeScreenId);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(1);
  const size = useDeviceSize(device, orientation);
  const displayScale = device.displayScale ?? 1;

  const html = useMemo(() => {
    if (!doc) return '';
    return buildStandaloneHtml({
      doc,
      screenId,
      width: size.width,
      height: size.height,
      mode: 'preview',
      includeAllScreens: true,
      title: `${doc.name} preview`,
    });
  }, [doc, screenId, size.width, size.height]);

  useEffect(() => {
    const update = () => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const availableW = rect.width - 80;
      const availableH = rect.height - 80;
      const scale = Math.min(1.2, availableW / size.width, availableH / size.height);
      setFitScale(Math.max(0.2, scale));
    };
    update();
    const observer = new ResizeObserver(update);
    if (viewportRef.current) observer.observe(viewportRef.current);
    return () => observer.disconnect();
  }, [size.width, size.height]);

  const scale = fitScale * displayScale;

  return (
    <div className="preview-stage">
      <div className="preview-bar">
        <div className="device-selector" style={{ flex: 1 }}>
          <div style={{ width: 300 }}>
            <DeviceControls compact />
          </div>
        </div>
        <span className="chip primary"><Icon name="smartphone" size={12} /> {device.name}</span>
        <span className="chip">{size.width} × {size.height}</span>
        <span className="chip">{Math.round(scale * 100)}%</span>
      </div>
      <div className="preview-viewport" ref={viewportRef}>
        <div className="preview-frame neon" style={{ width: size.width * scale, height: size.height * scale }}>
          <iframe
            title="Device preview"
            srcDoc={html}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left', borderRadius: 24, border: '1px solid rgba(255,255,255,0.12)' }}
          />
          <span className="preview-meta">
            {device.name} · {size.width}×{size.height} @ {device.pixelRatio}x {safeArea ? '· safe areas on' : ''}
          </span>
        </div>
      </div>
    </div>
  );
}
