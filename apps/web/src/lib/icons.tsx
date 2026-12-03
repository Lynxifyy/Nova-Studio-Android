import type { ComponentType } from 'react';
import * as Lucide from 'lucide-react';
import type { LucideProps } from 'lucide-react';

function pascal(name: string): string {
  return name
    .split(/[-_\s]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

export function iconComponent(name: string): ComponentType<LucideProps> {
  const candidates = [name, pascal(name)];
  for (const candidate of candidates) {
    const component = (Lucide as unknown as Record<string, ComponentType<LucideProps>>)[candidate];
    if (component) return component;
  }
  return Lucide.Circle;
}

export function Icon({ name, size = 16, strokeWidth = 1.8, ...rest }: { name: string; size?: number; strokeWidth?: number } & Omit<LucideProps, 'size' | 'name'>) {
  const Component = iconComponent(name);
  return <Component size={size} strokeWidth={strokeWidth} {...rest} />;
}
