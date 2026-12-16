// React rendering for Tern's `:::` blocks inside bb messages. Markdown between
// and inside blocks goes through bb's own Markdown renderer, bound to the same
// message so nested fences (code, mermaid, svg, chart) render as they do in
// the timeline.
import { useState, type ReactElement, type ReactNode } from "react";
import { Markdown, type PluginMessageDirectiveMessage } from "@get-bb/plugin-sdk/app";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";
import {
  parseList,
  parseStat,
  parseStep,
  type BlockNode,
  type ListItem,
  type TernNode,
} from "./parse";

const CALLOUT_ICON: Record<string, string> = {
  note: "Info",
  tip: "Lightbulb",
  important: "MessageSquareWarning",
  warning: "TriangleAlert",
  caution: "OctagonAlert",
  insight: "Sparkles",
};

const STEP_ICON = { done: "Check", failed: "X", pending: "Circle", plain: "Dot" } as const;

interface Ctx {
  message: PluginMessageDirectiveMessage;
}

function Md({ text, ctx, inline = false }: { text: string; ctx: Ctx; inline?: boolean }) {
  return (
    <Markdown
      content={text}
      experimental_message={ctx.message}
      className={cn("tern-md", inline && "tern-md-inline")}
    />
  );
}

export function TernNodes({ nodes, ctx }: { nodes: TernNode[]; ctx: Ctx }): ReactElement {
  return (
    <>
      {nodes.map((node, i) =>
        node.type === "md" ? <Md key={i} text={node.text} ctx={ctx} /> : <Block key={i} node={node} ctx={ctx} />,
      )}
    </>
  );
}

function Block({ node, ctx }: { node: BlockNode; ctx: Ctx }): ReactElement {
  switch (node.kind) {
    case "callout":
      return (
        <div className="tern-callout" data-tone={node.tone ?? "accent"}>
          <Icon name={CALLOUT_ICON[node.name] ?? "Info"} className="tern-co-ic" aria-hidden />
          <div className="tern-co-body">
            <div className="tern-co-title">{node.title || node.label}</div>
            <TernNodes nodes={node.children} ctx={ctx} />
          </div>
        </div>
      );
    case "fold":
      return <Details node={node} ctx={ctx} />;
    case "tabs":
      return <Tabs node={node} ctx={ctx} />;
    case "columns":
      return (
        <Group node={node} member="column" className="tern-columns">
          {(member, i) => (
            <div key={i} className="tern-column">
              {member.title ? <div className="tern-column-title">{member.title}</div> : null}
              <TernNodes nodes={member.children} ctx={ctx} />
            </div>
          )}
        </Group>
      );
    case "cards":
      return (
        <Group node={node} member="card" className="tern-cards">
          {(member, i) => (
            <div key={i} className="tern-card">
              {member.title ? <div className="tern-card-head">{member.title}</div> : null}
              <div className="tern-card-body">
                <TernNodes nodes={member.children} ctx={ctx} />
              </div>
            </div>
          )}
        </Group>
      );
    case "tab":
    case "column":
    case "card":
      // A lone member that grouping did not wrap (can't happen after parseTern); show its content.
      return <TernNodes nodes={node.children} ctx={ctx} />;
    case "steps":
      return <Steps node={node} ctx={ctx} />;
    case "stats":
      return <Stats node={node} />;
    case "tree":
      return <Tree node={node} ctx={ctx} />;
  }
}

function Titled({ node, children }: { node: BlockNode; children: ReactNode }) {
  return (
    <section className="tern-titled">
      {node.title ? <div className="tern-block-title">{node.title}</div> : null}
      {children}
    </section>
  );
}

function Details({ node, ctx }: { node: BlockNode; ctx: Ctx }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("tern-details", open && "open")}>
      <button type="button" className="tern-summary" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="ChevronRight" className="tern-chev" aria-hidden />
        {node.title || node.label}
      </button>
      {open ? (
        <div className="tern-details-body">
          <TernNodes nodes={node.children} ctx={ctx} />
        </div>
      ) : null}
    </div>
  );
}

/** Members of a tabs/columns/cards block; Markdown before the first member joins member 1. */
function members(node: BlockNode, member: BlockNode["kind"]): BlockNode[] {
  const out: BlockNode[] = [];
  let lead: TernNode[] = [];
  for (const child of node.children) {
    if (child.type === "block" && child.kind === member) {
      out.push(out.length === 0 && lead.length > 0 ? { ...child, children: [...lead, ...child.children] } : child);
      lead = [];
    } else if (out.length === 0) {
      lead.push(child);
    } else {
      out[out.length - 1] = { ...out[out.length - 1]!, children: [...out[out.length - 1]!.children, child] };
    }
  }
  if (out.length === 0 && lead.length > 0) {
    out.push({ ...node, kind: member, title: "", children: lead });
  }
  return out;
}

function Group({
  node,
  member,
  className,
  children,
}: {
  node: BlockNode;
  member: BlockNode["kind"];
  className: string;
  children: (member: BlockNode, index: number) => ReactNode;
}) {
  return (
    <Titled node={node}>
      <div className={className}>{members(node, member).map(children)}</div>
    </Titled>
  );
}

function Tabs({ node, ctx }: { node: BlockNode; ctx: Ctx }) {
  const tabs = members(node, "tab");
  const [active, setActive] = useState(0);
  const current = tabs[Math.min(active, tabs.length - 1)];
  return (
    <Titled node={node}>
      <div className="tern-tabs" role="tablist">
        {tabs.map((tab, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={tab === current}
            className={cn("tern-tab", tab === current && "on")}
            onClick={() => setActive(i)}
          >
            {tab.title || `Tab ${i + 1}`}
          </button>
        ))}
      </div>
      {current ? (
        <div className="tern-tab-body" role="tabpanel">
          <TernNodes nodes={current.children} ctx={ctx} />
        </div>
      ) : null}
    </Titled>
  );
}

function listSource(node: BlockNode): string {
  return node.children.map((child) => (child.type === "md" ? child.text : "")).join("\n");
}

function Steps({ node, ctx }: { node: BlockNode; ctx: Ctx }) {
  const items = parseList(listSource(node));
  return (
    <Titled node={node}>
      <ol className="tern-steps">
        {items.map((item, i) => {
          const step = parseStep(item.text);
          return (
            <li key={i} className="tern-step" data-status={step.status}>
              <span className="tern-step-glyph">
                <Icon name={STEP_ICON[step.status]} aria-hidden />
              </span>
              <div className="tern-step-text">
                <Md text={step.text} ctx={ctx} inline />
              </div>
            </li>
          );
        })}
      </ol>
    </Titled>
  );
}

function Stats({ node }: { node: BlockNode }) {
  const stats = parseList(listSource(node)).map((item) => parseStat(item.text));
  return (
    <Titled node={node}>
      <div className="tern-stats">
        {stats.map((stat, i) => (
          <div key={i} className="tern-stat">
            <div className="tern-stat-label">{stat.label}</div>
            {stat.value !== null ? (
              <div className="tern-stat-value">{stat.value}</div>
            ) : (
              <div className="tern-stat-value">
                <span className="tern-stat-before">{stat.before}</span>
                <span className="tern-stat-arrow">→</span>
                {stat.after}
              </div>
            )}
            {stat.delta ? (
              <div className="tern-stat-sub" data-sign={stat.delta.startsWith("+") ? "up" : stat.delta.startsWith("−") ? "down" : "flat"}>
                {stat.delta}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </Titled>
  );
}

function Tree({ node, ctx }: { node: BlockNode; ctx: Ctx }) {
  const items = parseList(listSource(node));
  return (
    <Titled node={node}>
      <div className="tern-tree">
        <TreeLevel items={items} depth={0} ctx={ctx} />
      </div>
    </Titled>
  );
}

function TreeLevel({ items, depth, ctx }: { items: ListItem[]; depth: number; ctx: Ctx }): ReactElement {
  return (
    <>
      {items.map((item, i) => {
        const [head, ...rest] = item.text.split("\n");
        const folder = item.children.length > 0 || /\/\s*$/.test(head ?? "");
        return (
          <div key={i} className="tern-tree-node" style={{ ["--d" as string]: depth }}>
            <div className={cn("tern-tree-row", folder && "dir")}>
              <Icon name={folder ? "Folder" : "File"} className="tern-tree-ic" aria-hidden />
              <span className="tern-tree-lbl">
                <Md text={head ?? ""} ctx={ctx} inline />
              </span>
            </div>
            {rest.length > 0 ? (
              <div className="tern-tree-note">
                <Md text={rest.join("\n")} ctx={ctx} inline />
              </div>
            ) : null}
            {item.children.length > 0 ? <TreeLevel items={item.children} depth={depth + 1} ctx={ctx} /> : null}
          </div>
        );
      })}
    </>
  );
}
