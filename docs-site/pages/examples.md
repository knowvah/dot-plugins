# Examples

These pages use the plugin for VitePress themselves. A graph can appear in three ways.

## A drawing

This drawing was made when the site was built. Your browser loads no script for it.

```graphviz
digraph {
  rankdir=LR
  write -> build -> publish
  build -> write [label="try again"]
}
```

## A live sample

Change the text, and the drawing follows. **Reset** brings the first text back.

```dot sample engine=neato
graph {
  hub -- one
  hub -- two
  hub -- three
  hub -- four
}
```

## The source

Sometimes the text itself is what you want to show.

```dot
digraph {
  // from left to right
  rankdir=LR
  text -> drawing
}
```
