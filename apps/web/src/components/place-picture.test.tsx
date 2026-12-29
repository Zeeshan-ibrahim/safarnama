import { render, screen } from "@testing-library/react";
import { Gallery, PlacePicture } from "./place-picture";

const picture = (name: string) => ({
  small: `https://pictures.example/s/${name}`,
  large: `https://pictures.example/l/${name}`,
  alt: name,
});

it("shows a drawing until there is a photo", () => {
  const props = { category: "lake", seed: "a", className: "" };
  const { container, rerender } = render(
    <PlacePicture picture={undefined} {...props} />,
  );
  expect(container.querySelector("svg")).toBeInTheDocument();
  rerender(<PlacePicture picture={picture("a")} {...props} />);
  expect(container.querySelector("svg")).toBeNull();
  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "https://pictures.example/s/a",
  );
});

it("describes every photo of a place", () => {
  render(<Gallery pictures={[picture("The lake"), picture("The shore")]} />);
  expect(screen.getAllByRole("img").map((i) => i.getAttribute("alt"))).toEqual([
    "The lake",
    "The shore",
  ]);
});
