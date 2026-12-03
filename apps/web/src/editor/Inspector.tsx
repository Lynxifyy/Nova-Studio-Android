import { useState, type ReactNode } from 'react';
import {
  GLASS_PRESETS, getComponentSpec, getActiveScreen, type Interaction, type NovaNode, type RuntimeState,
} from '@nova/core';
import { ColorField, Field, NumberField, Segmented, Select, Switch, TextArea, TextInput, Tooltip } from '../components/ui';
import { Icon } from '../lib/icons';
import { useEditor, useSelectedNodes } from '../store/editor';

function Section({ title, icon, children, defaultOpen = true, action }: { title: string; icon?: string; children: ReactNode; defaultOpen?: boolean; action?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="section">
      <div className="section-head-row" onClick={() => setOpen(!open)}>
        <span className="label"><Icon name={icon ?? 'chevron-down'} size={12} /> {title}</span>
        <span className="row" style={{ gap: 4 }}>
          {action}
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={12} style={{ color: 'var(--text-3)' }} />
        </span>
      </div>
      {open ? <div className="section-body" onClick={(event) => event.stopPropagation()}>{children}</div> : null}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="property-row">
      <span>{label}</span>
      {children}
    </div>
  );
}

function radiusValue(node: NovaNode): number {
  return Array.isArray(node.style.radius) ? node.style.radius[0] : node.style.radius;
}

export function Inspector() {
  const nodes = useSelectedNodes();
  const doc = useEditor((state) => state.doc);
  const capabilities = useEditor((state) => state.capabilities);
  const store = useEditor();
  const [radiusMode, setRadiusMode] = useState<'uniform' | 'corners'>('uniform');
  const [stateTab, setStateTab] = useState<RuntimeState>('hover');

  if (!doc) return null;
  const screen = getActiveScreen(doc);
  const node = nodes[0];

  if (!node) {
    return (
      <div className="panel-body">
        <Section title="Screen" icon="smartphone">
          <Field label="Name">
            <TextInput value={screen.name} onChange={(event) => store.renameScreen(screen.id, event.target.value)} />
          </Field>
          <div className="field-grid">
            <Field label="Width">
              <NumberField value={screen.width} min={120} max={4000} suffix="px" onChange={(value) => store.setScreenPath('width', value)} />
            </Field>
            <Field label="Height">
              <NumberField value={screen.height} min={120} max={4000} suffix="px" onChange={(value) => store.setScreenPath('height', value)} />
            </Field>
          </div>
          <Field label="Background">
            <TextInput className="input-mono" value={screen.background} onChange={(event) => store.setScreenPath('background', event.target.value)} />
          </Field>
          <Field label="Elements">
            <span className="small subtle">{screen.nodes.length} top-level · {screen.breakpoints.length} breakpoint(s)</span>
          </Field>
        </Section>

        <Section title="Project" icon="folder">
          <Field label="Name">
            <TextInput value={doc.name} onChange={(event) => store.setProjectName(event.target.value)} />
          </Field>
          <Field label="Description">
            <TextArea value={doc.meta.description} onChange={(event) => store.setDocMeta('description', event.target.value)} style={{ minHeight: 60 }} />
          </Field>
          <Field label="Tags" hint="Comma separated">
            <TextInput value={doc.meta.tags.join(', ')} onChange={(event) => store.setDocMeta('tags', event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean))} />
          </Field>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small subtle">Target format</span>
            <span className="chip primary">{doc.format}</span>
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="small subtle">Updated</span>
            <span className="tiny subtle">{new Date(doc.updatedAt).toLocaleString()}</span>
          </div>
        </Section>

        <div className="inspector-empty">
          <span className="icon"><Icon name="text-cursor" size={18} /></span>
          <span className="small">Select an element on the canvas or in the layers panel to edit its properties.</span>
        </div>
      </div>
    );
  }

  const spec = getComponentSpec(node.type);
  const multi = nodes.length > 1;
  const readOnly = !capabilities.edit;
  const style = node.style;
  const parentId = useEditor.getState().selection.length === 1 ? undefined : undefined;

  const setStyle = (path: string, value: unknown) => { if (!readOnly) store.setStylePath(path, value); };
  const setText = (path: string, value: unknown) => { if (!readOnly) store.setTextPath(path, value); };
  const setLayout = (path: string, value: unknown) => { if (!readOnly) store.setLayoutPath(path, value); };

  return (
    <div className="panel-body">
      <div className="row" style={{ gap: 8, padding: '2px 2px 4px' }}>
        <span className="icon-btn sm" style={{ background: 'var(--primary-container)', color: 'var(--primary)' }}><Icon name={spec.icon} size={14} /></span>
        <div className="col" style={{ gap: 1, minWidth: 0, flex: 1 }}>
          <span className="small strong truncate">{multi ? `${nodes.length} elements selected` : node.name}</span>
          <span className="tiny subtle">{multi ? 'Changes apply to every selected element' : `${spec.label} · ${node.id.slice(-6)}`}</span>
        </div>
        {!multi ? (
          <div className="row" style={{ gap: 2 }}>
            <button type="button" className="icon-btn sm" title="Duplicate" onClick={() => store.duplicateSelection()}><Icon name="copy" size={13} /></button>
            <button type="button" className="icon-btn sm" title="Delete" onClick={() => store.deleteSelection()}><Icon name="trash" size={13} /></button>
          </div>
        ) : null}
      </div>

      {readOnly ? <div className="callout warn"><Icon name="lock" size={14} /><div>Read-only role: property changes are disabled.</div></div> : null}

      <Section title="Layout" icon="layout-grid">
        <Row label="Mode">
          <Select
            value={node.layout.mode}
            onChange={(value) => setLayout('mode', value)}
            options={[
              { value: 'absolute', label: 'Free (absolute)' },
              { value: 'row', label: 'Row' },
              { value: 'column', label: 'Column' },
              { value: 'grid', label: 'Grid' },
            ]}
          />
        </Row>
        {node.layout.mode === 'absolute' ? (
          <>
            <div className="field-grid">
              <Field label="X"><NumberField value={node.frame.x} onChange={(value) => store.setFrameField('x', value)} suffix="px" /></Field>
              <Field label="Y"><NumberField value={node.frame.y} onChange={(value) => store.setFrameField('y', value)} suffix="px" /></Field>
              <Field label="Width"><NumberField value={node.frame.width} min={1} onChange={(value) => store.setFrameField('width', value)} suffix="px" /></Field>
              <Field label="Height"><NumberField value={node.frame.height} min={1} onChange={(value) => store.setFrameField('height', value)} suffix="px" /></Field>
            </div>
            <div className="field-grid">
              <Field label="Horizontal">
                <Select value={node.constraints.horizontal} onChange={(value) => store.setConstraint('horizontal', value)} options={[
                  { value: 'left', label: 'Pin left' }, { value: 'right', label: 'Pin right' }, { value: 'center', label: 'Center' },
                  { value: 'scale', label: 'Scale' }, { value: 'leftRight', label: 'Left + right' },
                ]} />
              </Field>
              <Field label="Vertical">
                <Select value={node.constraints.vertical} onChange={(value) => store.setConstraint('vertical', value)} options={[
                  { value: 'top', label: 'Pin top' }, { value: 'bottom', label: 'Pin bottom' }, { value: 'center', label: 'Center' },
                  { value: 'scale', label: 'Scale' }, { value: 'topBottom', label: 'Top + bottom' },
                ]} />
              </Field>
            </div>
          </>
        ) : (
          <>
            <div className="field-grid">
              <Field label="Gap"><NumberField value={node.layout.gap} min={0} onChange={(value) => setLayout('gap', value)} suffix="px" /></Field>
              <Field label="Columns"><NumberField value={node.layout.columns} min={1} max={8} onChange={(value) => setLayout('columns', value)} /></Field>
            </div>
            <div className="field-grid">
              <Field label="Justify">
                <Select value={node.layout.justify} onChange={(value) => setLayout('justify', value)} options={[
                  { value: 'start', label: 'Start' }, { value: 'center', label: 'Center' }, { value: 'end', label: 'End' },
                  { value: 'spaceBetween', label: 'Space between' }, { value: 'spaceAround', label: 'Space around' }, { value: 'spaceEvenly', label: 'Space evenly' },
                ]} />
              </Field>
              <Field label="Align">
                <Select value={node.layout.align} onChange={(value) => setLayout('align', value)} options={[
                  { value: 'start', label: 'Start' }, { value: 'center', label: 'Center' }, { value: 'end', label: 'End' }, { value: 'stretch', label: 'Stretch' },
                ]} />
              </Field>
            </div>
          </>
        )}
        <span className="mini-label">Padding</span>
        <div className="field-grid four">
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
            <Field key={side} label={side.slice(0, 1).toUpperCase()}>
              <NumberField value={node.layout.padding[side]} min={0} onChange={(value) => setLayout(`padding.${side}`, value)} />
            </Field>
          ))}
        </div>
      </Section>

      <Section title="Appearance" icon="palette">
        <Row label="Fill"><ColorField value={style.fill} onChange={(value) => setStyle('fill', value)} /></Row>
        <div className="switch-row"><span>Gradient</span><Switch checked={Boolean(style.gradient)} onChange={(value) => setStyle('gradient', value ? { type: 'linear', angle: 135, stops: [{ color: '#4c8dff', position: 0 }, { color: '#8b5cf6', position: 1 }] } : null)} /></div>
        {style.gradient ? (
          <div className="col" style={{ gap: 6 }}>
            <div className="field-grid">
              <Field label="Type">
                <Select value={style.gradient.type} onChange={(value) => setStyle('gradient', { ...style.gradient!, type: value })} options={[
                  { value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'conic', label: 'Conic' },
                ]} />
              </Field>
              <Field label="Angle"><NumberField value={style.gradient.angle} onChange={(value) => setStyle('gradient', { ...style.gradient!, angle: value })} suffix="°" /></Field>
            </div>
            {style.gradient.stops.map((stop, index) => (
              <div key={index} className="row" style={{ gap: 6 }}>
                <ColorField value={stop.color} onChange={(value) => {
                  const stops = style.gradient!.stops.map((entry, i) => (i === index ? { ...entry, color: value } : entry));
                  setStyle('gradient', { ...style.gradient!, stops });
                }} />
                <NumberField value={Math.round(stop.position * 100)} min={0} max={100} suffix="%" onChange={(value) => {
                  const stops = style.gradient!.stops.map((entry, i) => (i === index ? { ...entry, position: value / 100 } : entry));
                  setStyle('gradient', { ...style.gradient!, stops });
                }} />
                <button type="button" className="icon-btn sm" title="Remove stop" onClick={() => setStyle('gradient', { ...style.gradient!, stops: style.gradient!.stops.filter((_, i) => i !== index) })}><Icon name="x" size={11} /></button>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-outlined" onClick={() => setStyle('gradient', { ...style.gradient!, stops: [...style.gradient!.stops, { color: '#ffffff', position: 1 }] })}><Icon name="plus" size={12} /> Add stop</button>
          </div>
        ) : null}
        <Row label="Border"><ColorField value={style.stroke} onChange={(value) => setStyle('stroke', value)} /></Row>
        <div className="field-grid">
          <Field label="Border width"><NumberField value={style.strokeWidth} min={0} max={24} onChange={(value) => setStyle('strokeWidth', value)} suffix="px" /></Field>
          <Field label="Opacity">
            <div className="row" style={{ gap: 6 }}>
              <input className="slider" type="range" min={0} max={1} step={0.01} value={style.effects.opacity} onChange={(event) => setStyle('effects.opacity', Number(event.target.value))} />
              <span className="mono tiny">{Math.round(style.effects.opacity * 100)}%</span>
            </div>
          </Field>
        </div>
        <div className="switch-row"><span>Corner radius</span>
          <Segmented value={radiusMode} onChange={setRadiusMode} options={[{ value: 'uniform', label: 'Uniform' }, { value: 'corners', label: 'Corners' }]} />
        </div>
        {radiusMode === 'uniform' ? (
          <Row label="Radius"><NumberField value={radiusValue(node)} min={0} max={999} onChange={(value) => setStyle('radius', value)} suffix="px" /></Row>
        ) : (
          <div className="field-grid four">
            {(['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const).map((corner, index) => {
              const current = Array.isArray(style.radius) ? style.radius[index] : style.radius;
              return (
                <Field key={corner} label={corner === 'topLeft' ? 'TL' : corner === 'topRight' ? 'TR' : corner === 'bottomRight' ? 'BR' : 'BL'}>
                  <NumberField value={current} min={0} onChange={(value) => {
                    const next: [number, number, number, number] = Array.isArray(style.radius) ? [...style.radius] : [style.radius, style.radius, style.radius, style.radius];
                    next[index] = value;
                    setStyle('radius', next);
                  }} />
                </Field>
              );
            })}
          </div>
        )}
        <Row label="Blend mode">
          <Select value={style.effects.blendMode} onChange={(value) => setStyle('effects.blendMode', value)} options={['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'].map((mode) => ({ value: mode, label: mode }))} />
        </Row>
        <div className="switch-row"><span>Clip content</span><Switch checked={style.effects.clipContent} onChange={(value) => setStyle('effects.clipContent', value)} /></div>
        <div className="switch-row"><span>Layer blur</span><NumberField value={style.effects.blur} min={0} max={80} onChange={(value) => setStyle('effects.blur', value)} /></div>
        <Row label="Outer glow"><ColorField value={style.effects.outerGlow} onChange={(value) => setStyle('effects.outerGlow', value)} /></Row>
        {style.effects.outerGlow !== 'transparent' ? (
          <Row label="Glow spread"><NumberField value={style.effects.glowSpread} min={0} max={200} onChange={(value) => setStyle('effects.glowSpread', value)} /></Row>
        ) : null}

        <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <span className="mini-label">Shadows · {style.shadows.length}</span>
          <button type="button" className="icon-btn sm" title="Add shadow" onClick={() => setStyle('shadows', [...style.shadows, { x: 0, y: 12, blur: 32, spread: -12, color: 'rgba(0,0,0,0.55)', inset: false }])}><Icon name="plus" size={12} /></button>
        </div>
        {style.shadows.map((shadow, index) => (
          <div key={index} className="col" style={{ gap: 6, padding: 8, borderRadius: 8, border: '1px solid var(--outline)', background: 'var(--surface-2)' }}>
            <div className="row">
              <span className="mono tiny grow">shadow {index + 1}</span>
              <Switch checked={shadow.inset} onChange={(value) => setStyle('shadows', style.shadows.map((s, i) => (i === index ? { ...s, inset: value } : s)))} label="Inset" />
              <button type="button" className="icon-btn sm" title="Remove" onClick={() => setStyle('shadows', style.shadows.filter((_, i) => i !== index))}><Icon name="x" size={11} /></button>
            </div>
            <div className="field-grid four">
              {(['x', 'y', 'blur', 'spread'] as const).map((key) => (
                <Field key={key} label={key}>
                  <NumberField value={shadow[key]} onChange={(value) => setStyle('shadows', style.shadows.map((s, i) => (i === index ? { ...s, [key]: value } : s)))} />
                </Field>
              ))}
            </div>
            <ColorField value={shadow.color} onChange={(value) => setStyle('shadows', style.shadows.map((s, i) => (i === index ? { ...s, color: value } : s)))} />
          </div>
        ))}
      </Section>

      <Section title="Glassmorphism" icon="sparkles">
        <div className="switch-row"><span>Enable glass surface</span><Switch checked={style.glass.enabled} onChange={(value) => setStyle('glass.enabled', value)} /></div>
        {style.glass.enabled ? (
          <>
            <div className="glass-presets">
              {GLASS_PRESETS.map((preset) => (
                <button key={preset.id} type="button" className="glass-preset" title={preset.description} onClick={() => {
                  store.dispatch('Apply glass preset', useEditor.getState().selection.map((id) => ({
                    k: 'node.set' as const, id, path: 'style', value: { ...style, ...preset.style, glass: { ...preset.glass } },
                  })));
                }}>
                  <span className="glass-demo" style={{ backdropFilter: `blur(${Math.min(18, preset.glass.blur / 2)}px)`, background: `${preset.glass.tint}${Math.round(preset.glass.tintOpacity * 255).toString(16).padStart(2, '0')}` }} />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
            <Row label="Blur"><NumberField value={style.glass.blur} min={0} max={80} onChange={(value) => setStyle('glass.blur', value)} suffix="px" /></Row>
            <Row label="Tint"><ColorField value={style.glass.tint} onChange={(value) => setStyle('glass.tint', value)} /></Row>
            <Row label="Tint opacity">
              <div className="row" style={{ gap: 6 }}>
                <input className="slider" type="range" min={0} max={1} step={0.01} value={style.glass.tintOpacity} onChange={(event) => setStyle('glass.tintOpacity', Number(event.target.value))} />
                <span className="mono tiny">{Math.round(style.glass.tintOpacity * 100)}%</span>
              </div>
            </Row>
            <Row label="Border opacity">
              <div className="row" style={{ gap: 6 }}>
                <input className="slider" type="range" min={0} max={1} step={0.01} value={style.glass.borderOpacity} onChange={(event) => setStyle('glass.borderOpacity', Number(event.target.value))} />
                <span className="mono tiny">{Math.round(style.glass.borderOpacity * 100)}%</span>
              </div>
            </Row>
            <Row label="Specular">
              <div className="row" style={{ gap: 6 }}>
                <input className="slider" type="range" min={0} max={1} step={0.01} value={style.glass.specular} onChange={(event) => setStyle('glass.specular', Number(event.target.value))} />
                <span className="mono tiny">{Math.round(style.glass.specular * 100)}%</span>
              </div>
            </Row>
            <Row label="Saturation"><NumberField value={style.glass.saturation} min={0} max={300} onChange={(value) => setStyle('glass.saturation', value)} suffix="%" /></Row>
          </>
        ) : (
          <div className="callout info"><Icon name="sparkles" size={14} /><div>Enable glass to get real backdrop blur, translucent tint, specular border and layered shadows.</div></div>
        )}
      </Section>

      {node.text ? (
        <Section title="Typography" icon="type">
          <Field label="Text">
            <TextArea value={node.text.value} onChange={(event) => setText('value', event.target.value)} style={{ minHeight: 56 }} />
          </Field>
          <div className="field-grid">
            <Field label="Font">
              <TextInput value={node.text.fontFamily} onChange={(event) => setText('fontFamily', event.target.value)} />
            </Field>
            <Field label="Size"><NumberField value={node.text.fontSize} min={6} max={160} onChange={(value) => setText('fontSize', value)} suffix="px" /></Field>
          </div>
          <div className="field-grid">
            <Field label="Weight">
              <Select value={String(node.text.fontWeight)} onChange={(value) => setText('fontWeight', Number(value))} options={[300, 400, 500, 600, 700, 800].map((weight) => ({ value: String(weight), label: String(weight) }))} />
            </Field>
            <Field label="Align">
              <Segmented value={node.text.align} onChange={(value) => setText('align', value)} options={[
                { value: 'left', icon: 'alignLeft' }, { value: 'center', icon: 'alignCenter' }, { value: 'right', icon: 'alignRight' }, { value: 'justify', label: 'J' },
              ]} />
            </Field>
          </div>
          <div className="field-grid">
            <Field label="Letter spacing"><NumberField value={node.text.letterSpacing} step={0.1} min={-5} max={20} onChange={(value) => setText('letterSpacing', value)} /></Field>
            <Field label="Line height"><NumberField value={node.text.lineHeight} step={0.05} min={0.8} max={3} onChange={(value) => setText('lineHeight', value)} /></Field>
          </div>
          <Row label="Color"><ColorField value={node.text.color} onChange={(value) => setText('color', value)} /></Row>
          <div className="field-grid">
            <Field label="Decoration">
              <Select value={node.text.decoration} onChange={(value) => setText('decoration', value)} options={[{ value: 'none', label: 'None' }, { value: 'underline', label: 'Underline' }, { value: 'line-through', label: 'Strike' }]} />
            </Field>
            <Field label="Transform">
              <Select value={node.text.transform} onChange={(value) => setText('transform', value)} options={[{ value: 'none', label: 'None' }, { value: 'uppercase', label: 'Uppercase' }, { value: 'lowercase', label: 'Lowercase' }, { value: 'capitalize', label: 'Capitalize' }]} />
            </Field>
          </div>
        </Section>
      ) : null}

      {node.icon ? (
        <Section title="Icon" icon="star" defaultOpen={false}>
          <div className="field-grid">
            <Field label="Name"><TextInput value={node.icon.name} onChange={(event) => store.dispatch('Change icon', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'icon.name', value: event.target.value })))} /></Field>
            <Field label="Size"><NumberField value={node.icon.size} min={8} max={96} onChange={(value) => store.dispatch('Change icon', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'icon.size', value })))} /></Field>
          </div>
          <Row label="Color"><ColorField value={node.icon.color} onChange={(value) => store.dispatch('Change icon', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'icon.color', value })))} /></Row>
          <Row label="Position">
            <Select value={node.icon.position} onChange={(value) => store.dispatch('Change icon', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'icon.position', value })))} options={[
              { value: 'leading', label: 'Leading' }, { value: 'trailing', label: 'Trailing' }, { value: 'top', label: 'Top' }, { value: 'only', label: 'Icon only' },
            ]} />
          </Row>
        </Section>
      ) : null}

      {spec.props.length ? (
        <Section title="Component" icon="settings" defaultOpen>
          {spec.props.map((prop) => {
            const value = node.props[prop.key];
            if (prop.kind === 'boolean') {
              return <div key={prop.key} className="switch-row"><span>{prop.label}</span><Switch checked={Boolean(value)} onChange={(next) => store.setPropField(prop.key, next)} /></div>;
            }
            if (prop.kind === 'number') {
              return <Row key={prop.key} label={prop.label}><NumberField value={Number(value ?? 0)} min={prop.min} max={prop.max} step={prop.step} onChange={(next) => store.setPropField(prop.key, next)} /></Row>;
            }
            if (prop.kind === 'select') {
              return <Row key={prop.key} label={prop.label}><Select value={String(value ?? '')} onChange={(next) => store.setPropField(prop.key, next)} options={prop.options ?? []} /></Row>;
            }
            if (prop.kind === 'color') {
              return <Row key={prop.key} label={prop.label}><ColorField value={String(value ?? '#4c8dff')} onChange={(next) => store.setPropField(prop.key, next)} /></Row>;
            }
            if (prop.kind === 'options') {
              const list = Array.isArray(value) ? value.join(', ') : String(value ?? '');
              return (
                <Field key={prop.key} label={prop.label} hint="Comma separated">
                  <TextInput value={list} onChange={(event) => store.setPropField(prop.key, event.target.value.split(',').map((entry) => entry.trim()).filter(Boolean))} />
                </Field>
              );
            }
            if (prop.kind === 'textarea') {
              return <Field key={prop.key} label={prop.label}><TextArea value={String(value ?? '')} onChange={(event) => store.setPropField(prop.key, event.target.value)} style={{ minHeight: 60 }} /></Field>;
            }
            return <Field key={prop.key} label={prop.label}><TextInput value={String(value ?? '')} placeholder={prop.placeholder} onChange={(event) => store.setPropField(prop.key, event.target.value)} /></Field>;
          })}
          {spec.input !== 'none' ? (
            <div className="callout info"><Icon name="play" size={14} /><div>Input controls are interactive in Test mode; values typed there do not modify the document.</div></div>
          ) : null}
        </Section>
      ) : null}

      <Section title="States" icon="layers" defaultOpen={false}>
        <Segmented value={stateTab} onChange={setStateTab} options={[
          { value: 'hover', label: 'Hover' }, { value: 'pressed', label: 'Pressed' }, { value: 'focus', label: 'Focus' },
          { value: 'disabled', label: 'Disabled' }, { value: 'loading', label: 'Loading' },
        ]} />
        {(() => {
          const override = node.states[stateTab] ?? {};
          const patch = (next: Record<string, unknown>) => store.setStateOverride(stateTab, { ...override, ...next });
          return (
            <>
              <div className="switch-row"><span>Custom fill</span><Switch checked={Boolean(override.style?.fill)} onChange={(value) => {
                const nextStyle = { ...(override.style ?? {}) };
                if (value) nextStyle.fill = '#66a0ff';
                else delete nextStyle.fill;
                patch({ style: nextStyle });
              }} /></div>
              {override.style?.fill ? <ColorField value={override.style.fill} onChange={(value) => patch({ style: { ...override.style, fill: value } })} /> : null}
              <Row label="Opacity">
                <NumberField value={Math.round((override.opacity ?? 1) * 100)} min={0} max={100} suffix="%" onChange={(value) => patch({ opacity: value / 100 })} />
              </Row>
              <Row label="Scale">
                <NumberField value={Math.round((override.scale ?? 1) * 100)} min={50} max={150} suffix="%" onChange={(value) => patch({ scale: value / 100 })} />
              </Row>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => store.setStateOverride(stateTab, {})}><Icon name="rotate-ccw" size={12} /> Reset {stateTab} state</button>
              <div className="tiny subtle">Hover, pressed and focus states are applied by the runtime in Preview and Test modes.</div>
            </>
          );
        })()}
      </Section>

      <Section title="Animation" icon="play" defaultOpen={false}>
        <Row label="Preset">
          <Select value={node.animation.preset} onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.preset', value })))} options={[
            { value: 'none', label: 'None' }, { value: 'fadeIn', label: 'Fade in' }, { value: 'slideUp', label: 'Slide up' }, { value: 'slideDown', label: 'Slide down' },
            { value: 'slideLeft', label: 'Slide left' }, { value: 'slideRight', label: 'Slide right' }, { value: 'scaleIn', label: 'Scale in' },
            { value: 'pulse', label: 'Pulse' }, { value: 'float', label: 'Float' }, { value: 'shimmer', label: 'Shimmer' },
          ]} />
        </Row>
        <div className="field-grid">
          <Field label="Duration"><NumberField value={node.animation.duration} min={50} max={5000} step={50} suffix="ms" onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.duration', value })))} /></Field>
          <Field label="Delay"><NumberField value={node.animation.delay} min={0} max={5000} step={50} suffix="ms" onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.delay', value })))} /></Field>
        </div>
        <div className="field-grid">
          <Field label="Easing">
            <Select value={node.animation.easing} onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.easing', value })))} options={[
              { value: 'ease', label: 'Ease' }, { value: 'easeIn', label: 'Ease in' }, { value: 'easeOut', label: 'Ease out' }, { value: 'easeInOut', label: 'Ease in-out' }, { value: 'linear', label: 'Linear' }, { value: 'spring', label: 'Spring' },
            ]} />
          </Field>
          <Field label="Trigger">
            <Select value={node.animation.trigger} onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.trigger', value })))} options={[
              { value: 'mount', label: 'On mount' }, { value: 'click', label: 'On click' }, { value: 'hover', label: 'On hover' },
            ]} />
          </Field>
        </div>
        <div className="switch-row"><span>Loop</span><Switch checked={node.animation.loop} onChange={(value) => store.dispatch('Change animation', useEditor.getState().selection.map((id) => ({ k: 'node.set' as const, id, path: 'animation.loop', value })))} /></div>
      </Section>

      <Section title="Interactions" icon="play" defaultOpen={false}>
        {node.interactions.length === 0 ? <div className="tiny subtle">No interactions. Add one to navigate, toggle visibility, open a dialog or set a variable.</div> : null}
        {node.interactions.map((interaction, index) => {
          const update = (patch: Partial<Interaction>) => {
            const next = node.interactions.map((entry, i) => (i === index ? { ...entry, ...patch } as Interaction : entry));
            store.setInteractions(node.id, next);
          };
          return (
            <div key={interaction.id} className="col" style={{ gap: 6, padding: 8, borderRadius: 8, border: '1px solid var(--outline)', background: 'var(--surface-2)' }}>
              <div className="row">
                <span className="mono tiny grow">#{index + 1}</span>
                <button type="button" className="icon-btn sm" title="Remove interaction" onClick={() => store.setInteractions(node.id, node.interactions.filter((_, i) => i !== index))}><Icon name="x" size={11} /></button>
              </div>
              <div className="field-grid">
                <Field label="Trigger">
                  <Select value={interaction.trigger} onChange={(value) => update({ trigger: value as Interaction['trigger'] })} options={[
                    { value: 'click', label: 'Click' }, { value: 'hover', label: 'Hover' }, { value: 'focus', label: 'Focus' }, { value: 'change', label: 'Change' }, { value: 'longPress', label: 'Long press' },
                  ]} />
                </Field>
                <Field label="Action">
                  <Select value={interaction.action.type} onChange={(value) => {
                    const action = value === 'navigate' ? { type: 'navigate', screenId: doc.screens[0].id, transition: 'slide' }
                      : value === 'toggleVisibility' ? { type: 'toggleVisibility', targetId: node.id }
                        : value === 'openDialog' ? { type: 'openDialog', nodeId: node.id }
                          : value === 'closeDialog' ? { type: 'closeDialog', nodeId: node.id }
                            : value === 'setVariable' ? { type: 'setVariable', name: 'value', value: '' }
                              : value === 'openUrl' ? { type: 'openUrl', url: 'https://' }
                                : value === 'showToast' ? { type: 'showToast', message: 'Saved' }
                                  : value === 'setState' ? { type: 'setState', targetId: node.id, prop: 'checked', value: true }
                                    : { type: 'custom', script: '// custom logic' };
                    update({ action: action as Interaction['action'] });
                  }} options={[
                    { value: 'navigate', label: 'Navigate' }, { value: 'toggleVisibility', label: 'Toggle visibility' },
                    { value: 'openDialog', label: 'Open dialog' }, { value: 'closeDialog', label: 'Close dialog' },
                    { value: 'setVariable', label: 'Set variable' }, { value: 'openUrl', label: 'Open URL' },
                    { value: 'showToast', label: 'Show toast' }, { value: 'setState', label: 'Set state' }, { value: 'custom', label: 'Custom script' },
                  ]} />
                </Field>
              </div>
              {interaction.action.type === 'navigate' ? (
                <Field label="Target screen">
                  <Select value={interaction.action.screenId} onChange={(value) => update({ action: { ...interaction.action, screenId: value } as Interaction['action'] })} options={doc.screens.map((screenOption) => ({ value: screenOption.id, label: screenOption.name }))} />
                </Field>
              ) : null}
              {interaction.action.type === 'toggleVisibility' ? (
                <Field label="Target element">
                  <TextInput value={interaction.action.targetId} onChange={(event) => update({ action: { ...interaction.action, targetId: event.target.value } as Interaction['action'] })} />
                </Field>
              ) : null}
              {interaction.action.type === 'openDialog' || interaction.action.type === 'closeDialog' ? (
                <Field label="Dialog element">
                  <TextInput value={interaction.action.nodeId} onChange={(event) => update({ action: { ...interaction.action, nodeId: event.target.value } as Interaction['action'] })} />
                </Field>
              ) : null}
              {interaction.action.type === 'openUrl' ? (
                <Field label="URL">
                  <TextInput value={interaction.action.url} onChange={(event) => update({ action: { ...interaction.action, url: event.target.value } as Interaction['action'] })} />
                </Field>
              ) : null}
              {interaction.action.type === 'showToast' ? (
                <Field label="Message">
                  <TextInput value={interaction.action.message} onChange={(event) => update({ action: { ...interaction.action, message: event.target.value } as Interaction['action'] })} />
                </Field>
              ) : null}
              {interaction.action.type === 'setVariable' ? (
                <div className="field-grid">
                  <Field label="Name"><TextInput value={interaction.action.name} onChange={(event) => update({ action: { ...interaction.action, name: event.target.value } as Interaction['action'] })} /></Field>
                  <Field label="Value"><TextInput value={String(interaction.action.value)} onChange={(event) => update({ action: { ...interaction.action, value: event.target.value } as Interaction['action'] })} /></Field>
                </div>
              ) : null}
              {interaction.action.type === 'setState' ? (
                <div className="field-grid">
                  <Field label="Target"><TextInput value={interaction.action.targetId} onChange={(event) => update({ action: { ...interaction.action, targetId: event.target.value } as Interaction['action'] })} /></Field>
                  <Field label="Property"><TextInput value={interaction.action.prop} onChange={(event) => update({ action: { ...interaction.action, prop: event.target.value } as Interaction['action'] })} /></Field>
                </div>
              ) : null}
              {interaction.action.type === 'custom' ? (
                <Field label="Script" hint="Runs in the preview sandbox with (event, state, el).">
                  <TextArea className="input-mono" value={interaction.action.script} onChange={(event) => update({ action: { ...interaction.action, script: event.target.value } as Interaction['action'] })} />
                </Field>
              ) : null}
            </div>
          );
        })}
        <button type="button" className="btn btn-sm btn-outlined" onClick={() => store.setInteractions(node.id, [...node.interactions, { id: `int_${Date.now().toString(36)}`, trigger: 'click', action: { type: 'showToast', message: 'Hello from Nova' } }])}>
          <Icon name="plus" size={12} /> Add interaction
        </button>
      </Section>

      <Section title="Advanced" icon="code" defaultOpen={false}>
        <Row label="Element ID"><span className="mono tiny truncate">{node.id}</span></Row>
        <Row label="Type"><span className="chip">{node.type}</span></Row>
        <div className="switch-row"><span>Locked</span><Switch checked={node.locked} onChange={() => store.toggleLock(node.id)} /></div>
        <div className="switch-row"><span>Hidden</span><Switch checked={node.hidden} onChange={() => store.toggleHidden(node.id)} /></div>
        <div className="row" style={{ gap: 6 }}>
          <Tooltip label="Bring forward"><button type="button" className="btn btn-sm btn-outlined" onClick={() => store.reorderSelection(1)}><Icon name="arrow-up-right" size={12} /> Forward</button></Tooltip>
          <Tooltip label="Send backward"><button type="button" className="btn btn-sm btn-outlined" onClick={() => store.reorderSelection(-1)}><Icon name="arrow-left" size={12} /> Back</button></Tooltip>
        </div>
        {parentId ? null : null}
      </Section>
    </div>
  );
}
