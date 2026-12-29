import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { shrink } from "@/lib/shrink";
import { Pictures } from "./pictures";

vi.mock("@/lib/shrink", () => ({ shrink: vi.fn() }));

beforeAll(() => {
  // jsdom has no dialogs
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});

const picture = (id: string) => ({
  id,
  small: `https://pictures.example/s/${id}`,
  large: `https://pictures.example/l/${id}`,
  alt: `Photo ${id}`,
  uploader: "Person",
  created_at: "2026-12-29T08:00:00Z",
});

function show(count = 2) {
  const actions = {
    add: vi.fn(async () => null as string | null),
    makeMain: vi.fn(async () => null as string | null),
    remove: vi.fn(async () => null as string | null),
  };
  const pictures = Array.from({ length: count }, (_, i) => picture(`${i + 1}`));
  render(<Pictures place="Naran" pictures={pictures} {...actions} />);
  return actions;
}

function choose() {
  fireEvent.change(screen.getByLabelText("Add a picture"), {
    target: { files: [new File(["original"], "IMG_1.heic")] },
  });
  fireEvent.change(screen.getByLabelText(/What does it show/), {
    target: { value: "The river" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Add picture" }).closest("form")!,
  );
}

it("sends the shrunk picture, never the original", async () => {
  vi.mocked(shrink).mockResolvedValue(new Blob(["small"]));
  const { add } = show();
  choose();
  expect(await screen.findByText("Picture added.")).toBeInTheDocument();
  const sent = (add.mock.calls as unknown as [FormData][])[0]![0];
  expect((sent.get("file") as File).name).toBe("picture.jpg");
  expect((sent.get("file") as File).size).toBe(5);
  expect(sent.get("alt")).toBe("The river");
});

it("explains a file the browser can't read", async () => {
  vi.mocked(shrink).mockRejectedValue(new Error());
  const { add } = show();
  choose();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Save the picture as a JPEG",
  );
  expect(add).not.toHaveBeenCalled();
});

it("asks before removing, and keeps the question open when it fails", async () => {
  const { remove } = show();
  remove.mockResolvedValueOnce("Cloudinary didn't accept that.");
  fireEvent.click(screen.getByRole("button", { name: "Remove: Photo 2" }));
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remove picture" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("didn't accept");
  fireEvent.click(
    await screen.findByRole("button", { name: "Remove picture" }),
  );
  await waitFor(() =>
    expect(screen.queryByText("Remove this picture?")).toBeNull(),
  );
  expect(remove).toHaveBeenLastCalledWith("2");
});

it("changes the main picture, and stops at the limit", async () => {
  const { makeMain } = show(8);
  expect(screen.queryByLabelText("Add a picture")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Make main: Photo 3" }));
  expect(await screen.findByText("Main picture changed.")).toBeInTheDocument();
  expect(makeMain).toHaveBeenCalledWith("3");
});
