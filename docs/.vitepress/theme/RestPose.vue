<script setup lang="ts">
defineProps<{ rest: string; level: string; tPose: string; aPose: string }>()
</script>

<template>
  <svg role="img" viewBox="0 0 360 274" style="width: 100%; max-width: 480px" fill="currentColor" text-anchor="middle" font-size="14">
    <text x="128" y="20">{{ rest }}</text>
    <text x="282" y="20">{{ level }}</text>
    <g v-for="(pose, row) in [tPose, aPose]" :key="pose" :transform="`translate(0 ${34 + row * 122})`">
      <rect width="360" height="114" rx="10" fill="var(--vp-c-bg-soft)" />
      <text x="33" y="62" font-weight="600">{{ pose }}</text>
      <text v-if="row" x="195" y="64">≈40°</text>
      <g v-for="(x, col) in [128, 282]" :key="x" :transform="`translate(${x} 38)`">
        <circle cy="-17" r="10" />
        <g fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
          <path stroke="currentColor" d="M-14 0H14 M0-7V31L-13 63 M0 31l13 32" />
          <path v-if="!row" stroke="var(--vp-c-brand-1)" d="M-57 0H-14 M14 0H57" />
          <path v-else-if="!col" stroke="var(--vp-c-brand-1)" d="M-47 28L-14 0 M14 0L47 28" />
          <path v-else stroke="var(--vp-c-brand-1)" d="M-14 0l-3 22 24 13 M14 0l3 22-24 13" />
        </g>
      </g>
    </g>
  </svg>
</template>
