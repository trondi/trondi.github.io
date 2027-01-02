"use client";

import { lazy, Suspense } from "react";

const registry: Record<string, React.LazyExoticComponent<() => React.ReactElement>> = {
  "kubernetes-cluster":    lazy(() => import("./kubernetes-cluster").then((m) => ({ default: m.KubernetesClusterDiagram }))),
  "docker-concepts":       lazy(() => import("./docker-concepts").then((m) => ({ default: m.DockerConceptsDiagram }))),
  "rendering-strategies":  lazy(() => import("./rendering-strategies").then((m) => ({ default: m.RenderingStrategiesDiagram }))),
  "sse-shared-worker":     lazy(() => import("./sse-shared-worker").then((m) => ({ default: m.SseSharedWorkerDiagram }))),
  "jenkins-pipeline":      lazy(() => import("./jenkins-pipeline").then((m) => ({ default: m.JenkinsPipelineDiagram }))),
  "gitlab-jenkins-compare":lazy(() => import("./gitlab-jenkins-compare").then((m) => ({ default: m.GitlabJenkinsCompareDiagram }))),
  "pm2-concepts":          lazy(() => import("./pm2-concepts").then((m) => ({ default: m.Pm2ConceptsDiagram }))),
  "alarm-data-flow":       lazy(() => import("./alarm-data-flow").then((m) => ({ default: m.AlarmDataFlowDiagram }))),
  "alarm-update-strategy": lazy(() => import("./alarm-update-strategy").then((m) => ({ default: m.AlarmUpdateStrategyDiagram }))),
  "alarm-querykey-map":    lazy(() => import("./alarm-querykey-map").then((m) => ({ default: m.AlarmQuerykeyMapDiagram }))),
  "k8s-secret-injection":  lazy(() => import("./k8s-secret-injection").then((m) => ({ default: m.K8sSecretInjectionDiagram }))),
  "host-reverse-dependency": lazy(() => import("./host-reverse-dependency").then((m) => ({ default: m.HostReverseDependencyDiagram }))),
  "zone-restructure-map":  lazy(() => import("./zone-restructure-map").then((m) => ({ default: m.ZoneRestructureMapDiagram }))),
  "swarm-deploy-flow":     lazy(() => import("./swarm-deploy-flow").then((m) => ({ default: m.SwarmDeployFlowDiagram }))),
  "throttle-anchor-timeline": lazy(() => import("./throttle-anchor-timeline").then((m) => ({ default: m.ThrottleAnchorTimelineDiagram }))),
  "sse-proxy-error-chain": lazy(() => import("./sse-proxy-error-chain").then((m) => ({ default: m.SseProxyErrorChainDiagram }))),
  "alarm-read-markers":    lazy(() => import("./alarm-read-markers").then((m) => ({ default: m.AlarmReadMarkersDiagram }))),
  "sharedworker-scope":    lazy(() => import("./sharedworker-scope").then((m) => ({ default: m.SharedworkerScopeDiagram }))),
  "sparql-blanks":         lazy(() => import("./sparql-blanks").then((m) => ({ default: m.SparqlBlanksDiagram }))),
  "structure-three-lenses": lazy(() => import("./structure-three-lenses").then((m) => ({ default: m.StructureThreeLensesDiagram }))),
  "network-shapes":        lazy(() => import("./network-shapes").then((m) => ({ default: m.NetworkShapesDiagram }))),
  "tree-to-graph":         lazy(() => import("./tree-to-graph").then((m) => ({ default: m.TreeToGraphDiagram }))),
  "triple-chain":          lazy(() => import("./triple-chain").then((m) => ({ default: m.TripleChainDiagram }))),
  "a11y-inference":        lazy(() => import("./a11y-inference").then((m) => ({ default: m.A11yInferenceDiagram }))),
  "blog-ia-layers":        lazy(() => import("./blog-ia-layers").then((m) => ({ default: m.BlogIaLayersDiagram }))),
  "optimistic-vs-waiting": lazy(() => import("./optimistic-vs-waiting").then((m) => ({ default: m.OptimisticVsWaitingDiagram }))),
  "optimistic-refetch-race": lazy(() => import("./optimistic-refetch-race").then((m) => ({ default: m.OptimisticRefetchRaceDiagram }))),
  "optimistic-rapid-clicks": lazy(() => import("./optimistic-rapid-clicks").then((m) => ({ default: m.OptimisticRapidClicksDiagram }))),
  "monaco-cursor-extraction": lazy(() => import("./monaco-cursor-extraction").then((m) => ({ default: m.MonacoCursorExtractionDiagram }))),
  "ws-query-chain":        lazy(() => import("./ws-query-chain").then((m) => ({ default: m.WsQueryChainDiagram }))),
  "monaco-provider-dispose": lazy(() => import("./monaco-provider-dispose").then((m) => ({ default: m.MonacoProviderDisposeDiagram }))),
  "browser-rendering-pipeline": lazy(() => import("./browser-rendering-pipeline").then((m) => ({ default: m.BrowserRenderingPipelineDiagram }))),
  "stacking-context-order": lazy(() => import("./stacking-context-order").then((m) => ({ default: m.StackingContextOrderDiagram }))),
  "cls-session-window":   lazy(() => import("./cls-session-window").then((m) => ({ default: m.ClsSessionWindowDiagram }))),
};

export function DiagramBlock({ name }: { name: string }) {
  const Component = registry[name];
  if (!Component) return null;
  return (
    <Suspense fallback={
      <div className="my-2 flex h-40 items-center justify-center rounded-2xl border border-border bg-secondary/30 text-sm text-muted-foreground">
        다이어그램 로딩 중…
      </div>
    }>
      <Component />
    </Suspense>
  );
}
