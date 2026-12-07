<script setup lang="ts">
/**
 * Lambang merek untuk navbar.
 *
 * PillNav merender `logo` lewat render function, sehingga komponen dirender
 * dengan props bawaan. Varian ini sengaja hanya menampilkan tanda titik
 * (tanpa kata) karena label navigasi sudah memuat "Beranda" dan ruang
 * navbar di layar sempit lebih baik dipakai untuk pilihan menu.
 */
import BrandLogo from '../components/ui/BrandLogo.vue';
</script>

<template>
  <BrandLogo size="lg" :with-wordmark="false" />
</template>
