import { createComponentNode, defaultGlass, defaultStyle, getActiveScreen, type NovaNode } from '@nova/core';
import { Icon } from '../lib/icons';
import { useEditor } from '../store/editor';

interface Template {
  id: string;
  name: string;
  description: string;
  icon: string;
  build: (width: number, height: number) => NovaNode[];
}

const glassStyle = () => ({
  ...defaultStyle(),
  fill: 'rgba(255,255,255,0.06)',
  stroke: 'rgba(255,255,255,0.2)',
  strokeWidth: 1,
  radius: 26,
  glass: { ...defaultGlass(), enabled: true, blur: 28, tintOpacity: 0.08, borderOpacity: 0.22, specular: 0.7 },
});

const TEMPLATES: Template[] = [
  {
    id: 'login',
    name: 'Glass sign-in',
    description: 'Centered glass card with email, password and social sign-in.',
    icon: 'lock',
    build: (width, height) => {
      const cardWidth = Math.min(340, width - 32);
      const cardHeight = 380;
      const card = createComponentNode('card', {
        name: 'Sign-in card',
        frame: { x: Math.round((width - cardWidth) / 2), y: Math.round((height - cardHeight) / 2), width: cardWidth, height: cardHeight },
      });
      card.style = glassStyle();
      card.layout = { ...card.layout, mode: 'column', gap: 12, padding: { top: 24, right: 22, bottom: 22, left: 22 } };
      card.text = undefined;
      const title = createComponentNode('text', { name: 'Title', frame: { x: 0, y: 0, width: cardWidth - 44, height: 34 } });
      title.text = { ...title.text!, value: 'Welcome back', fontSize: 24, fontWeight: 700 };
      title.style.fill = 'transparent';
      const subtitle = createComponentNode('text', { name: 'Subtitle', frame: { x: 0, y: 0, width: cardWidth - 44, height: 22 } });
      subtitle.text = { ...subtitle.text!, value: 'Sign in to continue building.', fontSize: 13, color: '#a3adbd' };
      subtitle.style.fill = 'transparent';
      const email = createComponentNode('textField', { name: 'Email', frame: { x: 0, y: 0, width: cardWidth - 44, height: 52 } });
      email.props = { ...email.props, placeholder: 'you@example.com' };
      email.text = { ...email.text!, value: 'Email' };
      const password = createComponentNode('textField', { name: 'Password', frame: { x: 0, y: 0, width: cardWidth - 44, height: 52 } });
      password.props = { ...password.props, placeholder: '••••••••' };
      password.text = { ...password.text!, value: 'Password' };
      const button = createComponentNode('button', { name: 'Sign in', frame: { x: 0, y: 0, width: cardWidth - 44, height: 48 } });
      button.text = { ...button.text!, value: 'Sign in', align: 'center' };
      const hint = createComponentNode('text', { name: 'Hint', frame: { x: 0, y: 0, width: cardWidth - 44, height: 18 } });
      hint.text = { ...hint.text!, value: 'New here? Create an account', fontSize: 11, color: '#8d97a6', align: 'center' };
      hint.style.fill = 'transparent';
      card.children = [title, subtitle, email, password, button, hint];
      return [card];
    },
  },
  {
    id: 'dashboard',
    name: 'Analytics dashboard',
    description: 'Top bar, stat cards, chart and activity list.',
    icon: 'bar-chart-3',
    build: (width, height) => {
      const nav = createComponentNode('navBar', { name: 'Top app bar', frame: { x: 0, y: 0, width, height: 64 } });
      nav.text = { ...nav.text!, value: 'Analytics' };
      const title = createComponentNode('text', { name: 'Headline', frame: { x: 20, y: 86, width: width - 40, height: 40 } });
      title.text = { ...title.text!, value: 'Your week in review', fontSize: 26, fontWeight: 700 };
      title.style.fill = 'transparent';
      const cards: NovaNode[] = [];
      const labels = ['Active users', 'Conversion', 'Revenue'];
      const values = ['24.8k', '12.4%', '$8,920'];
      const cardWidth = Math.round((width - 40 - 20) / 3);
      labels.forEach((label, index) => {
        const card = createComponentNode('card', { name: label, frame: { x: 20 + index * (cardWidth + 10), y: 138, width: cardWidth, height: 96 } });
        card.style = { ...glassStyle(), radius: 18 };
        card.text = { ...card.text!, value: label, fontSize: 11, color: '#a3adbd' };
        const value = createComponentNode('text', { name: 'Value', frame: { x: 0, y: 0, width: cardWidth - 24, height: 28 } });
        value.text = { ...value.text!, value: values[index], fontSize: 20, fontWeight: 700 };
        value.style.fill = 'transparent';
        card.children = [value];
        cards.push(card);
      });
      const chart = createComponentNode('chart', { name: 'Weekly chart', frame: { x: 20, y: 250, width: width - 40, height: 200 } });
      const list = createComponentNode('list', { name: 'Activity', frame: { x: 20, y: 466, width: width - 40, height: Math.max(160, height - 490) } });
      return [nav, title, ...cards, chart, list];
    },
  },
  {
    id: 'settings',
    name: 'Settings list',
    description: 'Grouped preference rows with switches and sliders.',
    icon: 'settings',
    build: (width, height) => {
      const nav = createComponentNode('navBar', { name: 'Top app bar', frame: { x: 0, y: 0, width, height: 64 } });
      nav.text = { ...nav.text!, value: 'Settings' };
      const card = createComponentNode('card', { name: 'Preferences', frame: { x: 20, y: 92, width: width - 40, height: 280 } });
      card.style = glassStyle();
      card.layout = { ...card.layout, mode: 'column', gap: 16, padding: { top: 20, right: 20, bottom: 20, left: 20 } };
      card.text = undefined;
      card.children = [
        createComponentNode('switch', { name: 'Notifications', frame: { x: 0, y: 0, width: width - 80, height: 32 } }),
        createComponentNode('switch', { name: 'Haptics', frame: { x: 0, y: 0, width: width - 80, height: 32 } }),
        createComponentNode('checkbox', { name: 'Beta features', frame: { x: 0, y: 0, width: width - 80, height: 28 } }),
        createComponentNode('slider', { name: 'Interface scale', frame: { x: 0, y: 0, width: width - 80, height: 40 } }),
      ];
      const danger = createComponentNode('button', { name: 'Reset preferences', frame: { x: 20, y: 396, width: 200, height: 46 } });
      danger.style = { ...danger.style, fill: 'rgba(255,107,107,0.14)' };
      danger.text = { ...danger.text!, value: 'Reset preferences', color: '#ff8f8f' };
      danger.icon = { ...danger.icon!, name: 'rotate-ccw', color: '#ff8f8f' };
      return [nav, card, danger];
    },
  },
  {
    id: 'onboarding',
    name: 'Onboarding hero',
    description: 'Gradient hero with paging dots and primary CTA.',
    icon: 'sparkles',
    build: (width, height) => {
      const hero = createComponentNode('frame', { name: 'Hero', frame: { x: 0, y: 0, width, height: Math.round(height * 0.55) } });
      hero.style = {
        ...defaultStyle(),
        fill: 'transparent',
        gradient: { type: 'linear', angle: 160, stops: [{ color: '#4c8dff', position: 0 }, { color: '#8b5cf6', position: 1 }] },
        radius: [0, 0, 40, 40],
      };
      const title = createComponentNode('text', { name: 'Title', frame: { x: 28, y: Math.round(height * 0.55) - 180, width: width - 56, height: 80 } });
      title.text = { ...title.text!, value: 'Create without limits.', fontSize: 32, fontWeight: 800, lineHeight: 1.15 };
      title.style.fill = 'transparent';
      const body = createComponentNode('text', { name: 'Body', frame: { x: 28, y: Math.round(height * 0.55) - 92, width: width - 56, height: 56 } });
      body.text = { ...body.text!, value: 'Design, preview and test interfaces on any device — then export real code.', fontSize: 14, color: '#dbe5f5', lineHeight: 1.5 };
      body.style.fill = 'transparent';
      const cta = createComponentNode('button', { name: 'Get started', frame: { x: 28, y: Math.round(height * 0.55) + 12, width: width - 56, height: 52 } });
      cta.text = { ...cta.text!, value: 'Get started', align: 'center' };
      const skip = createComponentNode('text', { name: 'Skip', frame: { x: 28, y: Math.round(height * 0.55) + 82, width: width - 56, height: 20 } });
      skip.text = { ...skip.text!, value: 'Skip for now', fontSize: 12, color: '#8d97a6', align: 'center' };
      skip.style.fill = 'transparent';
      return [hero, title, body, cta, skip];
    },
  },
];

export function TemplatesPanel() {
  const doc = useEditor((state) => state.doc);
  const insertNodes = useEditor((state) => state.insertNodes);
  if (!doc) return null;
  const screen = getActiveScreen(doc);

  return (
    <div className="col" style={{ gap: 0, height: '100%' }}>
      <div className="row" style={{ padding: '6px 8px', borderBottom: '1px solid var(--outline)' }}>
        <span className="label grow">Templates</span>
      </div>
      <div className="panel-body" style={{ overflow: 'auto', gap: 8 }}>
        <p className="tiny subtle">Insert a ready-made block into “{screen.name}”. Everything stays fully editable.</p>
        {TEMPLATES.map((template) => (
          <button
            key={template.id}
            type="button"
            className="component-tile"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            onClick={() => insertNodes(template.build(screen.width, screen.height))}
          >
            <span className="tile-icon" style={{ width: 32, height: 32 }}><Icon name={template.icon} size={16} /></span>
            <span className="col" style={{ gap: 2, textAlign: 'left' }}>
              <span className="tile-label">{template.name}</span>
              <span className="tile-desc">{template.description}</span>
            </span>
            <Icon name="plus" size={14} style={{ color: 'var(--text-3)' }} />
          </button>
        ))}
        <div className="callout info">
          <Icon name="info" size={14} />
          <div>Templates are groups of regular elements — you can ungroup, restyle or delete any part.</div>
        </div>
      </div>
    </div>
  );
}
