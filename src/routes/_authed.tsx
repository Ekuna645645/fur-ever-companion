import { createFileRoute, redirect, Outlet } from "@tanstack/react-router";

/**
 * Pathless layout route: everything nested under it requires a signed-in user.
 * The leading underscore means it adds no URL segment — /app and /admin stay
 * where they are, they just inherit this guard.
 *
 * `user` comes from the root route's beforeLoad, so this is a context read, not
 * another round trip. Per-role checks live in the individual sections; this one
 * only answers "are you signed in at all".
 */
export const Route = createFileRoute("/_authed")({
  beforeLoad: ({ context, location }) => {
    if (!context.user) {
      throw redirect({
        to: "/login",
        // Bring them back to the page they actually wanted after login.
        search: { redirect: location.href },
      });
    }

    // Re-return the user so the context type narrows from `SessionUser | null`
    // to `SessionUser` for every descendant. Throwing alone proves it at runtime
    // but not to the compiler, which would leave each child page doing its own
    // null dance.
    return { user: context.user };
  },
  component: () => <Outlet />,
});
