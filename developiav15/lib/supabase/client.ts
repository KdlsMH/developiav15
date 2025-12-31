import { createBrowserClient as createSupabaseBrowserClient } from "@supabase/ssr"

let supabaseInstance: any = null

const isV0Environment = () => {
  if (typeof window === "undefined") return false
  const hostname = window.location.hostname
  const isV0 =
    hostname.includes("v0.dev") || hostname.includes("vusercontent.net") || hostname.includes("lite.vusercontent.net")
  console.log("[v0] isV0Environment check:", { hostname, isV0 })
  return isV0
}

const hasValidSupabaseConfig = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  console.log("[v0] Environment variable check:", {
    hasUrl: !!url,
    hasKey: !!key,
    urlPrefix: url?.substring(0, 30),
    keyLength: key?.length,
  })

  if (!url || !key) {
    console.log("[v0] Missing environment variables")
    return false
  }

  const isValidUrl = url.includes(".supabase.co") && url.startsWith("http")
  const isValidKey = key.length > 20

  console.log("[v0] Validation result:", { isValidUrl, isValidKey })

  return isValidUrl && isValidKey
}

const createMockClient = () => {
  console.log("[v0] Creating mock Supabase client for v0 preview")
  return {
    auth: {
      getSession: async () => {
        return { data: { session: null }, error: null }
      },
      getUser: async () => {
        return { data: { user: null }, error: null }
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        console.log("[v0] Mock login:", email)
        // Mock 성공 응답 - 실제 API 호출 없음
        return {
          data: {
            user: {
              id: "demo-user-" + Date.now(),
              email,
              user_metadata: {
                full_name: email.split("@")[0],
                avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${email}`,
              },
              created_at: new Date().toISOString(),
            },
            session: {
              access_token: "mock-access-token",
              refresh_token: "mock-refresh-token",
              expires_in: 3600,
              token_type: "bearer",
              user: {
                id: "demo-user-" + Date.now(),
                email,
              },
            },
          },
          error: null,
        }
      },
      signUp: async ({ email, password }: { email: string; password: string }) => {
        console.log("[v0] Mock signup:", email)
        return {
          data: {
            user: {
              id: "demo-user-" + Date.now(),
              email,
              user_metadata: { full_name: email.split("@")[0] },
            },
            session: {
              access_token: "mock-access-token",
              refresh_token: "mock-refresh-token",
            },
          },
          error: null,
        }
      },
      signOut: async () => {
        console.log("[v0] Mock signOut")
        return { error: null }
      },
      onAuthStateChange: (callback: any) => {
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
    from: (table: string) => ({
      select: (columns?: string) => ({
        eq: (col: string, val: any) => Promise.resolve({ data: [], error: null }),
        order: (col: string, opts?: any) => Promise.resolve({ data: [], error: null }),
        single: () => Promise.resolve({ data: null, error: null }),
      }),
      insert: (data: any) => ({
        select: () => ({
          single: () => Promise.resolve({ data: { id: "mock-id", ...data }, error: null }),
        }),
      }),
      update: (data: any) => ({
        eq: (col: string, val: any) => Promise.resolve({ data: null, error: null }),
      }),
      delete: () => ({
        eq: (col: string, val: any) => Promise.resolve({ data: null, error: null }),
      }),
      upsert: (data: any) => ({
        select: () => Promise.resolve({ data: { id: "mock-id", ...data }, error: null }),
      }),
    }),
    channel: (name: string) => ({
      on: (event: string, opts: any, callback?: any) => ({
        subscribe: () => Promise.resolve({ unsubscribe: () => {} }),
      }),
      subscribe: () => Promise.resolve({ unsubscribe: () => {} }),
    }),
    removeChannel: () => Promise.resolve(),
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, file: File) => ({
          data: { path },
          error: null,
        }),
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://mock-storage.supabase.co/${path}` },
        }),
      }),
    },
    _isV0Mock: true,
  }
}

export function createClient() {
  if (supabaseInstance) {
    console.log("[v0] Returning existing client instance")
    return supabaseInstance
  }

  const isV0 = isV0Environment()
  const hasValidConfig = hasValidSupabaseConfig()

  console.log("[v0] Client creation decision:", {
    isV0Environment: isV0,
    hasValidConfig: hasValidConfig,
    willUseMock: isV0 || !hasValidConfig,
  })

  // v0 환경이거나 설정이 없으면 Mock 사용
  if (isV0 || !hasValidConfig) {
    console.log("[v0] Using mock client (no real API calls)")
    supabaseInstance = createMockClient()
    return supabaseInstance
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  console.log("[v0] Creating real Supabase client with:", {
    url: supabaseUrl.substring(0, 30) + "...",
    keyLength: supabaseAnonKey.length,
  })

  try {
    supabaseInstance = createSupabaseBrowserClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        get(name: string) {
          if (typeof document === "undefined") return undefined
          const value = document.cookie
            .split("; ")
            .find((row) => row.startsWith(`${name}=`))
            ?.split("=")[1]
          return value
        },
        set(name: string, value: string, options: any) {
          if (typeof document === "undefined") return
          let cookie = `${name}=${value}`
          if (options?.maxAge) cookie += `; max-age=${options.maxAge}`
          if (options?.path) cookie += `; path=${options.path}`
          if (options?.sameSite) cookie += `; samesite=${options.sameSite}`
          document.cookie = cookie
        },
        remove(name: string, options: any) {
          if (typeof document === "undefined") return
          document.cookie = `${name}=; max-age=0; path=${options?.path || "/"}`
        },
      },
    })
    console.log("[v0] Real Supabase client created successfully with @supabase/ssr")
  } catch (e) {
    console.error("[v0] Error creating Supabase client, falling back to mock:", e)
    supabaseInstance = createMockClient()
  }

  return supabaseInstance
}

export { createClient as createBrowserClient }

export function isUsingMockClient() {
  const client = supabaseInstance || createClient()
  const isMock = client?._isV0Mock === true
  console.log("[v0] isUsingMockClient:", isMock)
  return isMock
}
