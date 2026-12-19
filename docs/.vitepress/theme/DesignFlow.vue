<script setup lang="ts">
defineProps<{
  camera: string
  cdn: string
  downloads: string
  browser: string
  tracking: string
  avatar: string
  drawing: string
  capture: string
  streaming: string
}>()
</script>

<template>
  <svg role="img" viewBox="0 0 360 274" style="width: 100%; max-width: 480px" fill="currentColor" text-anchor="middle" font-size="14">
    <rect x="2" y="82" width="356" height="111" rx="12" fill="var(--vp-c-bg-soft)" stroke="currentColor" />
    <g fill="none" stroke="var(--vp-c-brand-1)" stroke-width="2" stroke-linejoin="round">
      <path d="M54 39v76m-5-6 5 6 5-6 M238 55v10H80v50m-5-6 5 6 5-6" />
      <path d="M111 147h20m-6-5 6 5-6 5 M237 147h20m-6-5 6 5-6 5 M306 165v53m-5-6 5 6 5-6" />
    </g>
    <g font-weight="600">
      <text x="54" y="27">{{ camera }}</text>
      <text x="238" y="27">{{ cdn }}</text>
      <text x="180" y="106">{{ browser }}</text>
      <text x="240" y="260">{{ streaming }}</text>
    </g>
    <text x="238" y="46">{{ downloads }}</text>
    <text x="60" y="142">{{ tracking }}</text>
    <text x="60" y="162">MediaPipe</text>
    <text x="184" y="152">{{ avatar }}</text>
    <text x="306" y="152">{{ drawing }}</text>
    <text x="240" y="239">{{ capture }}</text>
  </svg>
</template>
