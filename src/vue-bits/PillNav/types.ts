/**
 * Tipe publik PillNav. Berkas komponen PillNav.vue memiliki blok `lang="ts"`
 * (bukan setup) berisi tipe dan helper render; mengekspor ulang lewat modul
 * `.vue` membuat vue-tsc gagal menyelesaikan tipe, jadi kontraknya dipisah di
 * sini dan diimpor oleh komponen.
 */
import type { Component, CSSProperties, VNode, VNodeChild } from 'vue';

/**
 * Apa pun yang boleh dirender sebagai logo/ikon: teks, VNode, komponen global
 * (mis. hasil impor `.vue`), atau fungsi render.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PillNavNode = string | number | boolean | null | undefined | VNode | Component<any> | (() => VNodeChild);

export interface PillNavItem {
  label: string;
  href?: string;
  icon?: PillNavNode;
  ariaLabel?: string;
}

/** Satu item menu navigasi publik. */
export interface NavItem {
  label: string;
  href: string;
}

/** Kontrak minimal komponen tautan (RouterLink, AppLink, atau <a>). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PillNavLinkComponent = string | import('vue').Component<any>;
/** Kontrak props PillNav: sengaja di luar SFC agar `defineProps` bisa merujuk tipe impor. */
export interface PillNavProps {
  logo?: PillNavNode;
  logoAlt?: string;
  logoHref?: string;
  items?: PillNavItem[];
  activeHref?: string;
  defaultActiveIndex?: number;
  onItemClick?: (item: PillNavItem, index: number, event: MouseEvent) => void;
  linkComponent?: PillNavLinkComponent;
  /** Dipakai saat menghubungkan PillNav ke `<script setup>` berisi `Component<any>`. */
  linkComponentLoose?: unknown;
  theme?: 'dark' | 'light';
  layout?: 'split' | 'joined';
  size?: 'sm' | 'md' | 'lg';
  surface?: 'glass' | 'solid' | 'none';
  itemStyle?: 'pill' | 'plain';
  hoverEffect?: 'fill' | 'glide' | 'none';
  indicator?: 'dot' | 'pill' | 'none';
  highlightColor?: string;
  highlightTextColor?: string;
  barColor?: string;
  textColor?: string;
  bounce?: number;
  stretch?: number;
  intro?: boolean;
  collapse?: 'auto' | 'always' | 'never';
  onMenuToggle?: (open: boolean) => void;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties | Record<string, string>;
}
