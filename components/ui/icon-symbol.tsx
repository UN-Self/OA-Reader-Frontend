import type { SymbolViewProps, SymbolWeight } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { CaretRight, Code, Gear, House, ListBullets } from '@/components/icons';

type IconSymbolName = Extract<
  SymbolViewProps['name'],
  'house.fill' | 'list.bullet' | 'gearshape.fill' | 'chevron.left.forwardslash.chevron.right' | 'chevron.right'
>;

const MAPPING: Record<IconSymbolName, React.ComponentType<ComponentProps<typeof House>>> = {
  'house.fill': House,
  'list.bullet': ListBullets,
  'gearshape.fill': Gear,
  'chevron.left.forwardslash.chevron.right': Code,
  'chevron.right': CaretRight,
};

export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: string;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolWeight;
}) {
  const Icon = MAPPING[name];
  return <Icon color={color} size={size} style={style} />;
}
