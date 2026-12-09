import {
  type LoaderFunctionArgs,
  Navigate,
  Outlet,
  redirect,
  useOutletContext,
} from "react-router";
import { fetchAuditLogById, fetchAuditLogs } from "@/entities/audit-logs";
import {
  fetchClientById,
  fetchClients,
  fetchScopeRoles,
} from "@/entities/clients";
import { fetchLogins } from "@/entities/logins";
import {
  fetchOfflineSessionById,
  fetchOfflineSessions,
} from "@/entities/offline-sessions";
import {
  fetchRealmById,
  fetchRealmOptions,
  fetchRealms,
  selectRealmOptions,
} from "@/entities/realms";
import { fetchRoleById, fetchRoles } from "@/entities/roles";
import { fetchSessions } from "@/entities/sessions";
import { fetchUserById, fetchUserRoles, fetchUsers } from "@/entities/users";
import {
  AuditLogDetail,
  AuditLogs,
  readAuditLogsListParams,
} from "@/pages/audit-logs";
import { ClientDetail, Clients, readClientsListParams } from "@/pages/clients";
import { Forbidden } from "@/pages/forbidden";
import { Login, loginLoader } from "@/pages/login";
import { Logins, readLoginsListParams } from "@/pages/logins";
import { NotFound } from "@/pages/not-found";
import {
  OfflineSessionDetail,
  OfflineSessions,
  readOfflineSessionsListParams,
} from "@/pages/offline-sessions";
import { Overview } from "@/pages/overview";
import { RealmDetail, Realms, readRealmsListParams } from "@/pages/realms";
import { RoleDetail, Roles, readRolesListParams } from "@/pages/roles";
import { readSessionsListParams, Sessions } from "@/pages/sessions";
import { readUsersListParams, UserDetail, Users } from "@/pages/users";
import { ADMIN_ROLE, getUser, hasRole, isAuthenticated } from "@/shared/auth";
import { realmScope } from "@/shared/lib";
import { Loader } from "@/shared/ui/Loader";
import bootstrap from "./bootstrap";
import { ErrorPage } from "./error";
import { Layout, SCOPED_ROOTS, type ShellOutletContext } from "./layout";
import { requestLogin, setOperator } from "./model/operator";
import {
  resolveActiveRealm,
  selectActiveRealmId,
  setActiveRealm,
} from "./model/realm";
import type { AppStore } from "./store/store";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const createAppLoader = (store: AppStore) => async () => {
  // Fetches config.json, then initializes keycloak once (PKCE, check-sso).
  await bootstrap();
  if (await isAuthenticated()) {
    store.dispatch(setOperator(await getUser()));
  }
  return null;
};

const requireAdmin = async () => {
  // Child loaders run in parallel with the root loader: do not assume the
  // root loader has finished initializing Keycloak yet.
  await bootstrap();
  if (!(await isAuthenticated())) {
    return redirect("/login");
  }
  if (!(await hasRole(ADMIN_ROLE))) {
    return redirect("/forbidden");
  }
  return null;
};

/**
 * Page loaders run after bootstrap. They live in their page slice and never
 * import the app layer; this wrapper is where the two are composed.
 */
const withBootstrap =
  <Args, Result>(loader: (args: Args) => Result) =>
  async (args: Args) => {
    await bootstrap();
    return loader(args);
  };

const CATALOG_LIMIT = 200;

/**
 * Page loaders live in their page slice (URL parsing); the route table
 * composes them with bootstrap and the store. List dispatches are
 * fire-and-forget so navigation is never blocked on the API (ADR-0002,
 * ADR-0003). Detail loaders await the main record so dependent dropdowns can
 * resolve from it; the slice still owns the result.
 */
const createRealmsListLoader =
  (store: AppStore) =>
  async ({ request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchRealms(readRealmsListParams(new URL(request.url).searchParams)),
    );
    // The catalog is the source of truth for the active realm's default
    // resolution (see app/model/realm listener).
    store.dispatch(fetchRealmOptions());
    return null;
  };

const createRealmDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (params.id) {
      store.dispatch(fetchRealmById(params.id));
    }
    return null;
  };

const createClientsListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchClients({
        ...readClientsListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    return null;
  };

const createClientDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (!params.id) {
      return null;
    }
    const client = await store
      .dispatch(fetchClientById(params.id))
      .unwrap()
      .catch(() => null);
    if (client) {
      // The realm scope backs the scope picker when the client inherits it.
      store.dispatch(fetchRealmById(client.realm_id));
      store.dispatch(fetchScopeRoles(client.id));
      store.dispatch(
        fetchRoles({
          realm_id: client.realm_id,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createUsersListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchUsers({
        ...readUsersListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    return null;
  };

const createUserDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (!params.id) {
      return null;
    }
    const user = await store
      .dispatch(fetchUserById(params.id))
      .unwrap()
      .catch(() => null);
    if (user) {
      store.dispatch(fetchUserRoles(user.id));
      store.dispatch(
        fetchRoles({
          realm_id: user.realm_id,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createRolesListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchRoles({
        ...readRolesListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    if (params.realmId) {
      store.dispatch(
        fetchClients({
          realm_id: params.realmId,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createRoleDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (!params.id) {
      return null;
    }
    const role = await store
      .dispatch(fetchRoleById(params.id))
      .unwrap()
      .catch(() => null);
    if (role) {
      store.dispatch(
        fetchClients({
          realm_id: role.realm_id,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createSessionsListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchSessions({
        ...readSessionsListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    // Name resolution for the user column needs the realm's users.
    if (params.realmId) {
      store.dispatch(
        fetchUsers({
          realm_id: params.realmId,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createLoginsListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchLogins({
        ...readLoginsListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    // Name resolution for the client column needs the realm's clients.
    if (params.realmId) {
      store.dispatch(
        fetchClients({
          realm_id: params.realmId,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createOfflineSessionsListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchOfflineSessions({
        ...readOfflineSessionsListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    // Name resolution for the user/client columns needs the realm's catalogs.
    if (params.realmId) {
      store.dispatch(
        fetchUsers({
          realm_id: params.realmId,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
      store.dispatch(
        fetchClients({
          realm_id: params.realmId,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createOfflineSessionDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (!params.id) {
      return null;
    }
    const session = await store
      .dispatch(fetchOfflineSessionById(params.id))
      .unwrap()
      .catch(() => null);
    if (session) {
      store.dispatch(
        fetchUsers({
          realm_id: session.realm_id,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
      store.dispatch(
        fetchClients({
          realm_id: session.realm_id,
          limit: CATALOG_LIMIT,
          offset: 0,
        }),
      );
    }
    return null;
  };

const createAuditLogsListLoader =
  (store: AppStore) =>
  async ({ params, request }: LoaderFunctionArgs) => {
    await bootstrap();
    store.dispatch(
      fetchAuditLogs({
        ...readAuditLogsListParams(new URL(request.url).searchParams),
        ...realmScope(params.realmId),
      }),
    );
    return null;
  };

const createAuditLogDetailLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    if (params.id) {
      store.dispatch(fetchAuditLogById(params.id));
    }
    return null;
  };

/** Load the full realm catalog once; callers that need it await this. */
const loadRealmCatalog = async (store: AppStore) => {
  if (selectRealmOptions(store.getState()).length > 0) {
    return;
  }
  await store
    .dispatch(fetchRealmOptions())
    .unwrap()
    .catch(() => undefined);
};

/**
 * Landing: resolve the default realm so the shell pill and the scoped sidebar
 * links are correct the moment the global overview renders.
 */
const createOverviewLoader = (store: AppStore) => async () => {
  await bootstrap();
  await loadRealmCatalog(store);
  await store.dispatch(resolveActiveRealm());
  return null;
};

/**
 * Guard for `/:realmId/...`: validate the path realm against the catalog and
 * mirror it into the store. An unknown id never renders scoped data.
 */
const createRealmGuardLoader =
  (store: AppStore) =>
  async ({ params }: LoaderFunctionArgs) => {
    await bootstrap();
    await loadRealmCatalog(store);
    const realm = selectRealmOptions(store.getState()).find(
      (option) => option.id === params.realmId,
    );
    if (!realm) {
      return redirect("/realms");
    }
    if (selectActiveRealmId(store.getState()) !== realm.id) {
      store.dispatch(setActiveRealm(realm));
    }
    return null;
  };

/**
 * Unprefixed scoped paths (`/clients`, `/clients/:id`) predate realm scoping.
 * Redirect them under the active realm; when no realm can be resolved, fall
 * back to `/realms`. The path comes from the request rather than the splat
 * param so the bare root (`/clients`, no splat) redirects too.
 */
const createUnscopedRedirectLoader =
  (store: AppStore) =>
  async ({ request }: LoaderFunctionArgs) => {
    await bootstrap();
    const { pathname, search } = new URL(request.url);
    const splat = pathname.replace(/^\/+/, "");
    await loadRealmCatalog(store);
    if (selectActiveRealmId(store.getState()) === null) {
      await store.dispatch(resolveActiveRealm());
    }
    const realmId = selectActiveRealmId(store.getState());
    if (realmId === null) {
      return redirect("/realms");
    }
    return redirect(`/${realmId}/${splat}${search}`);
  };

/**
 * Passes the shell outlet context through the realm-scoped layout route.
 * React Router's `<Outlet/>` without an explicit `context` resets the outlet
 * context to `undefined`, so scoped pages would lose the active realm.
 */
const RealmScopedOutlet = () => {
  const context = useOutletContext<ShellOutletContext>();
  return <Outlet context={context} />;
};

const createLoginAction = (store: AppStore) => () => {
  // The backend serves the login form; this is a full-page redirect.
  store.dispatch(requestLogin());
  return null;
};

export const createRoutes = (store: AppStore) => {
  const appLoader = createAppLoader(store);
  const loginAction = createLoginAction(store);
  const loaders = {
    realmsList: createRealmsListLoader(store),
    realmDetail: createRealmDetailLoader(store),
    overview: createOverviewLoader(store),
    realmGuard: createRealmGuardLoader(store),
    unscopedRedirect: createUnscopedRedirectLoader(store),
    clientsList: createClientsListLoader(store),
    clientDetail: createClientDetailLoader(store),
    usersList: createUsersListLoader(store),
    userDetail: createUserDetailLoader(store),
    rolesList: createRolesListLoader(store),
    roleDetail: createRoleDetailLoader(store),
    sessionsList: createSessionsListLoader(store),
    loginsList: createLoginsListLoader(store),
    offlineSessionsList: createOfflineSessionsListLoader(store),
    offlineSessionDetail: createOfflineSessionDetailLoader(store),
    auditLogsList: createAuditLogsListLoader(store),
    auditLogDetail: createAuditLogDetailLoader(store),
  };

  return [
    {
      path: "/",
      loader: appLoader,
      errorElement: <ErrorPage />,
      HydrateFallback: Loader,
      children: [
        { index: true, element: <Navigate to="/overview" replace /> },
        {
          // Authenticated shell: the sidebar with internal navigation only
          // renders after requireAdmin passes. Public screens stay outside
          // so logged-out users never see internal details.
          loader: requireAdmin,
          element: <Layout />,
          children: [
            {
              path: "overview",
              loader: loaders.overview,
              element: <Overview />,
            },
            { path: "realms", loader: loaders.realmsList, element: <Realms /> },
            {
              path: "realms/:id",
              loader: loaders.realmDetail,
              element: <RealmDetail />,
            },
            {
              // Realm-scoped tree: the guard validates `:realmId` and mirrors
              // it into the store before any scoped screen loads (ADR-0005).
              path: ":realmId",
              loader: loaders.realmGuard,
              element: <RealmScopedOutlet />,
              children: [
                {
                  path: "clients",
                  loader: loaders.clientsList,
                  element: <Clients />,
                },
                {
                  path: "clients/:id",
                  loader: loaders.clientDetail,
                  element: <ClientDetail />,
                },
                {
                  path: "users",
                  loader: loaders.usersList,
                  element: <Users />,
                },
                {
                  path: "users/:id",
                  loader: loaders.userDetail,
                  element: <UserDetail />,
                },
                {
                  path: "roles",
                  loader: loaders.rolesList,
                  element: <Roles />,
                },
                {
                  path: "roles/:id",
                  loader: loaders.roleDetail,
                  element: <RoleDetail />,
                },
                {
                  path: "sessions",
                  loader: loaders.sessionsList,
                  element: <Sessions />,
                },
                {
                  path: "logins",
                  loader: loaders.loginsList,
                  element: <Logins />,
                },
                {
                  path: "offline-sessions",
                  loader: loaders.offlineSessionsList,
                  element: <OfflineSessions />,
                },
                {
                  path: "offline-sessions/:id",
                  loader: loaders.offlineSessionDetail,
                  element: <OfflineSessionDetail />,
                },
                {
                  path: "audit-logs",
                  loader: loaders.auditLogsList,
                  element: <AuditLogs />,
                },
                {
                  path: "audit-logs/:id",
                  loader: loaders.auditLogDetail,
                  element: <AuditLogDetail />,
                },
              ],
            },
            // Unprefixed scoped paths (`/clients`, `/clients/:id`) redirect
            // into the active realm. The static prefix outranks the dynamic
            // `:realmId` route, so `/clients` is never read as a realm id.
            ...SCOPED_ROOTS.flatMap((root) => [
              {
                path: root,
                loader: loaders.unscopedRedirect,
                element: <NotFound />,
              },
              {
                path: `${root}/*`,
                loader: loaders.unscopedRedirect,
                element: <NotFound />,
              },
            ]),
            { path: "*", element: <NotFound /> },
          ],
        },
        {
          path: "login",
          loader: withBootstrap(loginLoader),
          action: loginAction,
          element: <Login />,
        },
        { path: "forbidden", element: <Forbidden /> },
      ],
    },
  ];
};

// Vite's base is "/id/admin/gui/"; React Router wants a basename without the slash.
export const base = { basename: basePath === "" ? "/" : basePath };
