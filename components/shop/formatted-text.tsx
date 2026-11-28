import type {
  BlockContent,
  DefinitionContent,
  List,
  PhrasingContent,
} from "mdast";
import { Fragment } from "react";

/**
 * El Markdown acotado pintado como elementos de React. Recibe el árbol ya
 * filtrado por `markdownNodes`: el sanitizador es `server-only`, así que
 * filtra quien llama.
 */

export type HeadingStyle = {
  level: "h2" | "h3";
  className: string;
};

export function TextBlocks({
  nodes,
  headingStyle,
}: {
  nodes: readonly BlockContent[];
  headingStyle: HeadingStyle;
}) {
  return (
    <>
      {nodes.map((node, i) => (
        <Block key={i} node={node} headingStyle={headingStyle} />
      ))}
    </>
  );
}

/**
 * Los bloques que sobreviven al filtro. El `default` hace que un tipo nuevo
 * en el filtro no pinte nada hasta que se escriba su caso.
 */
function Block({
  node,
  headingStyle,
}: {
  node: BlockContent | DefinitionContent;
  headingStyle: HeadingStyle;
}) {
  switch (node.type) {
    case "paragraph":
      return (
        <p>
          <InlineNodes nodes={node.children} />
        </p>
      );

    case "heading": {
      // El nivel lo decide la página y no el texto.
      const Tag = headingStyle.level;
      return (
        <Tag className={headingStyle.className}>
          <InlineNodes nodes={node.children} />
        </Tag>
      );
    }

    case "list":
      return node.ordered ? (
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 marker:text-ink-tertiary">
          <ListItems node={node} headingStyle={headingStyle} />
        </ol>
      ) : (
        <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-ink-tertiary">
          <ListItems node={node} headingStyle={headingStyle} />
        </ul>
      );

    default:
      return null;
  }
}

function ListItems({
  node,
  headingStyle,
}: {
  node: List;
  headingStyle: HeadingStyle;
}) {
  return (
    <>
      {node.children.map((item, i) => (
        <li key={i}>
          {/*
            Un ítem contiene bloques. El párrafo va sin `<p>`, para que la
            viñeta no quede separada de su renglón.
          */}
          {item.children.map((child, j) =>
            child.type === "paragraph" ? (
              <InlineNodes key={j} nodes={child.children} />
            ) : (
              <Block key={j} node={child} headingStyle={headingStyle} />
            ),
          )}
        </li>
      ))}
    </>
  );
}

function InlineNodes({ nodes }: { nodes: readonly PhrasingContent[] }) {
  return (
    <>
      {nodes.map((node, i) => {
        switch (node.type) {
          case "text":
            return <Fragment key={i}>{node.value}</Fragment>;

          case "break":
            return <br key={i} />;

          case "strong":
            return (
              <strong key={i} className="font-medium text-ink">
                <InlineNodes nodes={node.children} />
              </strong>
            );

          case "emphasis":
            return (
              <em key={i}>
                <InlineNodes nodes={node.children} />
              </em>
            );

          default:
            return null;
        }
      })}
    </>
  );
}
