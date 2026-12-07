<script setup lang="ts">
defineProps<{ kind: 'design' | 'print' | 'merch' }>();
</script>

<template>
  <div class="discipline-art">
    <svg v-if="kind === 'design'" viewBox="0 0 460 270" fill="none" class="art-svg">
      <path
        d="M0 54 H460 M0 108 H460 M0 162 H460 M0 216 H460 M92 0 V270 M184 0 V270 M276 0 V270 M368 0 V270"
        stroke="currentColor"
        class="text-neutral-200 dark:text-neutral-800/80"
        stroke-width="0.75"
      />
      <path
        data-motion="svg-draw"
        d="M18 30 V18 H30 M430 18 H442 V30 M18 240 V252 H30 M430 252 H442 V240"
        stroke="#0070f3"
        stroke-opacity="0.6"
        stroke-width="1.2"
      />
      <g transform="translate(36, 52)">
        <path
          d="M12 0 H164 A12 12 0 0 1 176 12 V156 A12 12 0 0 1 164 168 H2 L0 168 V12 A12 12 0 0 1 12 0 Z"
          class="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
          stroke-width="1.2"
        />
        <line x1="0" y1="26" x2="176" y2="26" class="stroke-neutral-200 dark:stroke-neutral-800" stroke-width="1" />
        <rect x="12" y="10" width="22" height="5" rx="1.5" class="fill-neutral-300 dark:fill-neutral-700" />
        <text x="122" y="16" font-size="8" font-family="monospace" class="fill-neutral-500">mark.svg</text>
        <circle cx="66" cy="84" r="34" class="stroke-neutral-200 dark:stroke-neutral-800" stroke-dasharray="3 3" stroke-width="1" />
        <path d="M44 58 H80 A10 10 0 0 1 90 68 V100 A10 10 0 0 1 80 110 H42 V68 A10 10 0 0 1 44 58 Z" class="fill-neutral-950 dark:fill-neutral-100 stroke-[#0070f3]" stroke-width="1.4" />
        <circle cx="66" cy="84" r="9" class="fill-white dark:fill-neutral-950" />
        <circle cx="66" cy="84" r="3.5" fill="#0070f3" />
        <rect x="39" y="107" width="6" height="6" fill="#0070f3" />
        <line x1="42" y1="52" x2="92" y2="52" stroke="#0070f3" stroke-width="1" stroke-dasharray="2 2" />
        <rect x="64.5" y="49.5" width="5" height="5" fill="#fff" stroke="#0070f3" stroke-width="1.2" />
        <g transform="translate(116, 48)">
          <path d="M4 0 H40 A4 4 0 0 1 44 4 V14 A4 4 0 0 1 40 18 H0 V4 A4 4 0 0 1 4 0 Z" class="fill-neutral-950 dark:fill-neutral-100" />
          <path d="M4 24 H40 A4 4 0 0 1 44 28 V38 A4 4 0 0 1 40 42 H0 V28 A4 4 0 0 1 4 24 Z" fill="#0070f3" />
          <path d="M4 48 H40 A4 4 0 0 1 44 52 V62 A4 4 0 0 1 40 66 H0 V52 A4 4 0 0 1 4 48 Z" class="fill-neutral-300 dark:fill-neutral-700" />
          <path d="M4 72 H40 A4 4 0 0 1 44 76 V86 A4 4 0 0 1 40 90 H0 V76 A4 4 0 0 1 4 72 Z" class="fill-neutral-200 dark:fill-neutral-800" />
        </g>
        <text x="16" y="148" font-size="14" font-weight="700" class="fill-neutral-900 dark:fill-neutral-100">Aa</text>
        <rect x="42" y="138" width="68" height="4" rx="1" class="fill-neutral-300 dark:fill-neutral-700" />
        <rect x="42" y="146" width="44" height="3" rx="1" class="fill-neutral-200 dark:fill-neutral-800" />
      </g>
      <g transform="translate(232, 46)">
        <path
          d="M10 10 H166 A10 10 0 0 1 176 20 V132 A10 10 0 0 1 166 142 H0 V20 A10 10 0 0 1 10 10 Z"
          class="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
          stroke-width="1.2"
        />
        <path
          d="M18 24 H158 A6 6 0 0 1 164 30 V62 A6 6 0 0 1 158 68 H12 V30 A6 6 0 0 1 18 24 Z"
          class="fill-neutral-950 dark:fill-neutral-900 stroke-neutral-800"
          stroke-width="1"
        />
        <rect x="22" y="34" width="68" height="6" rx="1" fill="#ffffff" />
        <rect x="22" y="45" width="44" height="4" rx="1" class="fill-neutral-500" />
        <path d="M120 38 H150 A3 3 0 0 1 153 41 V51 A3 3 0 0 1 150 54 H117 V41 A3 3 0 0 1 120 38 Z" fill="#0070f3" />
        <rect x="12" y="78" width="46" height="48" rx="3" class="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" stroke-width="1" />
        <rect x="65" y="78" width="46" height="48" rx="3" class="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" stroke-width="1" />
        <rect x="118" y="78" width="46" height="48" rx="3" class="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-200 dark:stroke-neutral-800" stroke-width="1" />
        <g transform="translate(132, 66)">
          <path d="M10 0 H52 A10 10 0 0 1 62 10 V102 A10 10 0 0 1 52 112 H0 V10 A10 10 0 0 1 10 0 Z" class="fill-neutral-950 stroke-neutral-700" stroke-width="1.4" />
          <rect x="21" y="6" width="20" height="2.5" rx="1" class="fill-neutral-700" />
          <rect x="7" y="16" width="48" height="28" rx="2" fill="#0070f3" fill-opacity="0.9" />
          <rect x="7" y="50" width="22" height="22" rx="2" class="fill-neutral-800" />
          <rect x="33" y="50" width="22" height="22" rx="2" class="fill-neutral-800" />
          <rect x="7" y="78" width="48" height="7" rx="1" class="fill-neutral-800" />
          <path d="M10 92 H52 A3 3 0 0 1 55 95 V101 A3 3 0 0 1 52 104 H7 V95 A3 3 0 0 1 10 92 Z" class="fill-neutral-100" />
        </g>
      </g>
    </svg>

    <svg v-else-if="kind === 'print'" viewBox="0 0 340 245" fill="none" class="art-svg">
      <path
        d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
        stroke="currentColor"
        class="text-neutral-200 dark:text-neutral-800/80"
        stroke-width="0.75"
      />
      <g transform="translate(52, 46) rotate(-4)">
        <path
          d="M8 0 H118 A8 8 0 0 1 126 8 V144 A8 8 0 0 1 118 152 H0 V8 A8 8 0 0 1 8 0 Z"
          class="fill-white dark:fill-neutral-950 stroke-neutral-300 dark:stroke-neutral-800"
          stroke-width="1.2"
        />
        <rect x="12" y="14" width="102" height="56" rx="2" class="fill-neutral-100 dark:fill-neutral-900" />
        <circle cx="42" cy="42" r="13" fill="#0070f3" fill-opacity="0.8" />
        <circle cx="58" cy="42" r="13" class="fill-neutral-900 dark:fill-neutral-100" fill-opacity="0.65" />
        <rect x="12" y="82" width="76" height="5" rx="1" class="fill-neutral-800 dark:fill-neutral-200" />
        <rect x="12" y="94" width="96" height="3.5" rx="1" class="fill-neutral-300 dark:fill-neutral-700" />
        <rect x="12" y="104" width="64" height="3.5" rx="1" class="fill-neutral-300 dark:fill-neutral-700" />
        <rect x="12" y="128" width="22" height="7" fill="#06b6d4" />
        <rect x="38" y="128" width="22" height="7" fill="#f43f5e" />
        <rect x="64" y="128" width="22" height="7" fill="#f59e0b" />
        <rect x="90" y="128" width="22" height="7" class="fill-neutral-900 dark:fill-neutral-200" />
      </g>
      <g transform="translate(132, 68)">
        <path d="M10 0 H154 A10 10 0 0 1 164 10 V100 A10 10 0 0 1 154 110 H0 V10 A10 10 0 0 1 10 0 Z" class="fill-neutral-950 stroke-neutral-700" stroke-width="1.3" />
        <circle cx="12" cy="12" r="3" fill="#d4af37" />
        <circle cx="152" cy="12" r="3" fill="#d4af37" />
        <circle cx="12" cy="98" r="3" fill="#d4af37" />
        <circle cx="152" cy="98" r="3" fill="#d4af37" />
        <rect x="22" y="20" width="120" height="70" rx="2" class="fill-neutral-900 stroke-neutral-800" stroke-width="1" />
        <rect x="32" y="34" width="66" height="7" rx="1" fill="#ffffff" />
        <rect x="32" y="47" width="90" height="4" rx="1" class="fill-neutral-500" />
        <path d="M35 62 H73 A3 3 0 0 1 76 65 V73 A3 3 0 0 1 73 76 H32 V65 A3 3 0 0 1 35 62 Z" fill="#0070f3" />
        <path d="M0 124 H164 M0 120 V128 M164 120 V128" stroke="#0070f3" stroke-width="1" />
        <rect x="44" y="116" width="76" height="16" rx="2" class="fill-neutral-950 stroke-neutral-700" stroke-width="0.9" />
        <text x="82" y="127" text-anchor="middle" font-size="8.5" font-family="monospace" fill="#ededed">300 × 100 cm</text>
      </g>
    </svg>

    <svg v-else viewBox="0 0 340 245" fill="none" class="art-svg">
      <path
        d="M0 61 H340 M0 122 H340 M0 183 H340 M85 0 V245 M170 0 V245 M255 0 V245"
        stroke="currentColor"
        class="text-neutral-200 dark:text-neutral-800/80"
        stroke-width="0.75"
      />
      <g transform="translate(36, 52)">
        <path d="M42 12 L64 6 C68 14 78 14 82 6 L104 12 L128 38 L112 56 L98 44 V134 H48 V44 L34 56 L18 38 L42 12 Z" class="fill-neutral-950 dark:fill-neutral-900 stroke-neutral-600" stroke-width="1.3" />
        <path d="M61 44 H85 A4 4 0 0 1 89 48 V76 A4 4 0 0 1 85 80 H57 V48 A4 4 0 0 1 61 44 Z" class="fill-neutral-800 stroke-[#0070f3]" stroke-width="1" />
        <circle cx="73" cy="58" r="6" fill="#ffffff" />
        <rect x="64" y="69" width="18" height="3" rx="1" fill="#0070f3" />
        <rect x="92" y="116" width="11" height="8" rx="1" class="fill-neutral-700" />
      </g>
      <g transform="translate(174, 46)">
        <polygon points="52,14 98,36 52,58 6,36" class="fill-neutral-200 dark:fill-neutral-800 stroke-neutral-400 dark:stroke-neutral-700" stroke-width="1.1" />
        <polygon points="6,36 52,58 52,114 6,92" class="fill-white dark:fill-neutral-950 stroke-neutral-400 dark:stroke-neutral-700" stroke-width="1.1" />
        <polygon points="52,58 98,36 98,92 52,114" class="fill-neutral-100 dark:fill-neutral-900 stroke-neutral-400 dark:stroke-neutral-700" stroke-width="1.1" />
        <polygon points="38,44 66,30 74,34 46,48" fill="#0070f3" fill-opacity="0.85" />
        <polygon points="62,68 88,56 88,78 62,90" class="fill-neutral-900 dark:fill-neutral-200" fill-opacity="0.85" />
      </g>
      <g transform="translate(210, 148)">
        <path d="M12 0 H80 A12 12 0 0 1 92 12 V44 A12 12 0 0 1 80 56 H0 V12 A12 12 0 0 1 12 0 Z" class="fill-white dark:fill-neutral-950 stroke-neutral-400 dark:stroke-neutral-600" stroke-width="1.2" stroke-dasharray="4 2.5" />
        <circle cx="26" cy="28" r="13" fill="#0070f3" />
        <path d="M21 28 L25 32 L33 23" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="46" y="19" width="34" height="6" rx="1" class="fill-neutral-900 dark:fill-neutral-100" />
        <rect x="46" y="30" width="24" height="4" rx="1" class="fill-neutral-300 dark:fill-neutral-700" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.discipline-art {
  position: relative;
  display: flex;
  height: 100%;
  width: 100%;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--bg-subtle);
}
.art-svg {
  position: relative;
  height: 100%;
  width: 100%;
  transition: transform 300ms var(--motion-ease);
}
:global(.group:hover) .art-svg { transform: scale(1.02); }
@media (prefers-reduced-motion: reduce) {
  .art-svg { transition: none; }
}
</style>
