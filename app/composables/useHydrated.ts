/**
 * True once the page has hydrated on the client.
 *
 * Server-rendered forms are live HTML before Vue attaches its handlers, so a
 * click landing in that window triggers a native form submit: the page reloads
 * and whatever the student had typed is lost. Interactive controls stay disabled
 * until this flips, which closes that window and, as a side effect, gives the
 * end-to-end tests something real to wait for.
 */
export function useHydrated() {
  const hydrated = ref(false)

  onMounted(() => {
    hydrated.value = true
  })

  return hydrated
}
