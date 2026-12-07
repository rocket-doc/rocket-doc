import { IsBrokenRefError } from "@/lib/ref";
import { Alert } from "antd";
import { Component, ErrorInfo, ReactNode } from "react";
import { useLocation } from "react-router-dom";

type ErrorProps = {
  title?: string;
  message?: string;
};
export function Error({ title, message }: ErrorProps) {
  return (
    <div className="flex justify-center items-center h-screen">
      <div className="text-center">
        <h1>{title || "An error occured!"}</h1>
        {message && <p>{message}</p>}
      </div>
    </div>);
}

type BoundaryProps = {
  children: ReactNode;
  // The boundary is reset when this key changes, eg. when navigating to another page
  resetKey?: string;
  fallback: (error: unknown) => ReactNode;
};

type BoundaryState = { error: unknown; resetKey?: string };

class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.warn("Rocket Doc could not render a section of the specification", error, info.componentStack);
  }

  render() {
    return this.state.error ? this.props.fallback(this.state.error) : this.props.children;
  }
}

// BrokenRefAlert is the inline message shown in place of a section using a broken reference
export function BrokenRefAlert({ error }: { error: unknown }) {
  const message = error instanceof globalThis.Error ? error.message : `${error}`;
  return (
    <Alert
      className="my-2"
      type="error"
      showIcon
      message={IsBrokenRefError(error) ? "Broken reference" : "This section could not be rendered"}
      description={<span className="font-mono text-xs break-all">{message}</span>}
    />
  );
}

// SectionBoundary isolates a section of a page: when it cannot be rendered (eg. a broken reference),
// an inline error replaces it and the rest of the page stays readable.
// Used the same way on OpenAPI and AsyncAPI pages.
export function SectionBoundary({ children, resetKey }: { children: ReactNode; resetKey?: string }) {
  return <Boundary resetKey={resetKey} fallback={(error) => <BrokenRefAlert error={error} />}>{children}</Boundary>;
}

// RouteBoundary is the last resort for errors a section does not catch: the error page is shown
// instead of a blank screen, and the next navigation renders normally again.
export function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Boundary
      resetKey={pathname}
      fallback={(error) => <Error message={error instanceof globalThis.Error ? error.message : `${error}`} />}
    >{children}</Boundary>
  );
}
