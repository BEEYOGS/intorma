/**
 * Keranjang belanja sederhana yang disimpan di localStorage.
 * Fungsi di sini murni (tidak menyentuh DOM) dan sudah diuji di src/lib.
 */
import { computed, readonly, ref } from 'vue';
import {
  addCartItem,
  cartTotalQty,
  loadCart,
  removeCartItem,
  saveCart,
  updateCartQty,
  type CartItem,
} from '../lib/cart';

const items = ref<CartItem[]>(loadCart());

export const cartItems = readonly(items);
export const cartCount = computed(() => items.value.length);
export const cartQuantity = computed(() => cartTotalQty(items.value));

function commit(next: CartItem[]): void {
  items.value = next;
  saveCart(next);
}

export function addToCart(serviceId: string, qty = 1): void {
  commit(addCartItem(items.value, serviceId, qty));
}

export function setCartQty(serviceId: string, qty: number): void {
  commit(updateCartQty(items.value, serviceId, qty));
}

export function removeFromCart(serviceId: string): void {
  commit(removeCartItem(items.value, serviceId));
}

export function clearCart(): void {
  commit([]);
}

/** Setel ulang dari storage (mis. setelah tab lain mengubahnya). */
export function reloadCart(): void {
  items.value = loadCart();
}
