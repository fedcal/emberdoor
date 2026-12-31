# Window, container, or no query

| The question | What to use |
|---|---|
| Does the same layout work at every width? | no query: a layout that wraps by itself |
| Does the change depend on where the component stands? | a container query |
| Does the change belong to the whole page, such as the main menu? | a `min-width` query on the window |

Start from the first line and stop at the first yes.

## No query

Cards that take as many columns as fit. `min(16rem, 100%)` keeps a card inside a very narrow place.

```css
.cards {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(16rem, 100%), 1fr));
}
```

## A container query

A product card that stands in the main column of one page and in the side column of another. The window is as wide in
both cases, so a query on the window cannot tell them apart. The parent becomes the container, because an element
cannot ask its own width.

```css
.product-slot {
  container: product / inline-size;
}
.product {
  display: grid;
}
@container product (min-width: 28rem) {
  .product {
    grid-template-columns: 10rem 1fr;
  }
}
```

A browser that does not know container queries shows the small version, which is complete.

## What to write in the review

For each component used in more than one width: its name, the places it stands in, which line of the table it uses and
why. "It uses a media query and stands in two columns" is a finding.

Source read on 2026-12-31: [CSS Conditional Rules 5, container queries](https://www.w3.org/TR/css-conditional-5/#container-queries).
