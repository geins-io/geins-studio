<script lang="ts" setup>
definePageMeta({
  layout: 'auth',
});

await nextTick();

const { isAuthenticated } = useGeinsAuth();
const route = useRoute();
watch(
  isAuthenticated,
  async (value) => {
    if (!value) {
      // `redirect` and `reason` from `logout()`, for the login page
      await navigateTo({ path: '/auth/login', query: route.query });
    }
  },
  { immediate: true },
);
</script>

<template>
  <AuthForm :loading="true" :show-invalid="false" mode="logout" />
</template>
