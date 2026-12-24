import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import { reportError } from "../shared/utils/reportError";

/** Shown instead of a blank screen when a page crashes or doesn't exist. */
export default function ErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;

  useEffect(() => {
    if (!notFound) reportError(error);
  }, [error, notFound]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-4 text-center bg-zinc-50 text-zinc-900">
      <h1 className="text-xl font-semibold">{notFound ? "We can't find that page" : "Something went wrong"}</h1>
      <p className="text-sm text-zinc-500">
        {notFound ? "The link may be old or mistyped." : "We've been told about it. Reloading usually fixes this."}
      </p>
      <div className="flex gap-4 text-sm font-medium text-emerald-600">
        {!notFound && <button onClick={() => window.location.reload()}>Reload</button>}
        <a href="/dashboard">Go to dashboard</a>
      </div>
    </div>
  );
}
