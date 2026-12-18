// ```openui fences. The renderer (OpenUI's runtime, its zod and the components) is a
// dynamic import, so bb only loads it the first time a reply holds a block; until
// then the fence shows as code.
import { Suspense, lazy } from "react";
import type { ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";

const OpenUIBlock = lazy(() => import("./block"));

export function OpenUIFence(props: ExperimentalCodeFenceRendererProps) {
  const { Original } = props;
  return (
    <Suspense fallback={<Original />}>
      <OpenUIBlock {...props} />
    </Suspense>
  );
}
