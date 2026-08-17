/**
 * Which profile the browser is currently acting as.
 *
 * There is no authentication in this build, so the profile id created at intake
 * is kept in localStorage and used to build dashboard links. Routes still carry
 * the profile id in the URL, so every page renders on the server without
 * touching browser storage. See DECISIONS.txt entry 10.
 */

const STORAGE_KEY = 'admissions.profileId'

export function useCurrentProfileId() {
  const profileId = useState<string | null>('currentProfileId', () => null)

  onMounted(() => {
    if (profileId.value === null) {
      profileId.value = window.localStorage.getItem(STORAGE_KEY)
    }
  })

  function setProfileId(id: string) {
    profileId.value = id

    if (import.meta.client) {
      window.localStorage.setItem(STORAGE_KEY, id)
    }
  }

  function clearProfileId() {
    profileId.value = null

    if (import.meta.client) {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  }

  return { profileId, setProfileId, clearProfileId }
}
