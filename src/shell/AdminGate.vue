<script setup lang="ts">
/**
 * Pemeriksa sesi konsol.
 *
 * Semua rute /admin dijaga di satu tempat: tanpa token, halaman login tampil.
 * Bila token ternyata sudah tidak sah, klien API mengembalikan 401 dan sesi
 * lokal dibuang supaya pengguna tidak terjebak di layar kosong.
 */
import { computed } from 'vue';
import { route } from '../lib/router';
import { adminSession } from '../stores/session';
import AdminLoginPage from '../pages/admin/AdminLoginPage.vue';
import AdminShell from './AdminShell.vue';

const authed = computed(() => Boolean(adminSession.value));
const loginPath = computed(() => route.path === '/admin/login');
</script>

<template>
  <AdminLoginPage v-if="!authed || loginPath" />
  <AdminShell v-else />
</template>
