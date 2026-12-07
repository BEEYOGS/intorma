/**
 * Komponen tautan yang dioper ke widget Vue Bits (PillNav, dsb).
 *
 * Widget pihak ketiga mengetik prop `linkComponent` sebagai
 * `string | Component`, sedangkan SFC `<script setup>` yang diimpor
 * vue-tsc diekspor sebagai `__VLS_WithSlots<DefineComponent<...>>`. Cast satu
 * kali di sini menjaga tipe internal widget tetap ketat tanpa `any` di
 * masing-masing pemakaian.
 */
import type { Component } from 'vue';
import AppLink from '../shell/AppLink.vue';

export const RouterLinkBridge = AppLink as unknown as Component;

export default RouterLinkBridge;
