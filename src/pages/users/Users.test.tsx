import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { getMockDb } from "@/mocks/db";
import { mockServer, resetMockDb } from "@/mocks/server";
import { renderRoute } from "@/test/render-route";

vi.mock("@/app/bootstrap", () => ({ default: async () => undefined }));

vi.mock("@/shared/auth", () => ({
  ADMIN_ROLE: "admin",
  isAuthenticated: async () => true,
  hasRole: async () => true,
  getUser: async () => ({ name: "admin", roles: ["admin"] }),
  getToken: async () => "test-token",
  forceTokenRefresh: async () => undefined,
}));

vi.mock("@/shared/config", () => ({
  getConfig: async () => ({
    app: { apiHome: "http://localhost" },
    auth: { url: "http://localhost", realm: "test", clientId: "local" },
  }),
}));

beforeAll(() => mockServer.listen({ onUnhandledFrame: "error" }));
beforeEach(() => resetMockDb());
afterAll(() => mockServer.close());

const TEST_REALM = "11111111-1111-1111-1111-111111111111";
const ADA_USER = "u0000000-0000-0000-0000-000000000001";

describe("users flow", () => {
  it("lists users with status badges", async () => {
    renderRoute(`/${TEST_REALM}/users`);

    expect(
      await screen.findByRole("link", { name: "ada@example.com" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "carol@example.com" }),
    ).toBeInTheDocument();
    expect(screen.getByText("deactivated")).toBeInTheDocument();
    // Realm-scoped: the `admin` realm's user stays hidden.
    expect(screen.queryByRole("link", { name: "dan@example.com" })).toBeNull();
  });

  it("clears the search filter from the input", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(`/${TEST_REALM}/users?q=ada`);

    await screen.findByRole("link", { name: "ada@example.com" });
    expect(
      screen.queryByRole("link", { name: "carol@example.com" }),
    ).toBeNull();

    await user.click(screen.getByRole("button", { name: "Clear search" }));

    expect(
      await screen.findByRole("link", { name: "carol@example.com" }),
    ).toBeInTheDocument();
    expect(
      new URLSearchParams(router.state.location.search).get("q"),
    ).toBeNull();
  });

  it("creates a user in the active realm", async () => {
    const user = userEvent.setup();
    renderRoute(`/${TEST_REALM}/users`);

    await user.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Email"), "erin@example.com");
    await user.type(within(dialog).getByLabelText("Password"), "ChangeMe123");
    await user.type(
      within(dialog).getByLabelText("Confirm password"),
      "ChangeMe123",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );

    expect(
      await screen.findByRole("link", { name: "erin@example.com" }),
    ).toBeInTheDocument();
    expect(
      getMockDb().users.find((user) => user.email === "erin@example.com")
        ?.realm_id,
    ).toBe(TEST_REALM);
  });

  it("blocks creation when the passwords do not match", async () => {
    const user = userEvent.setup();
    renderRoute(`/${TEST_REALM}/users`);

    await user.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    await user.type(
      within(dialog).getByLabelText("Email"),
      "frank@example.com",
    );
    await user.type(within(dialog).getByLabelText("Password"), "ChangeMe123");
    await user.type(
      within(dialog).getByLabelText("Confirm password"),
      "ChangeMe124",
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Create user" }),
    );

    expect(
      await within(dialog).findByText("Passwords do not match."),
    ).toBeInTheDocument();
    expect(
      getMockDb().users.find((user) => user.email === "frank@example.com"),
    ).toBeUndefined();
  });

  it("toggles the password visibility", async () => {
    const user = userEvent.setup();
    renderRoute(`/${TEST_REALM}/users`);

    await user.click(
      await screen.findByRole("button", { name: "Create user" }),
    );
    const dialog = await screen.findByRole("dialog");
    const password = within(dialog).getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");

    await user.click(
      within(dialog).getByRole("button", { name: "Show password" }),
    );

    expect(password).toHaveAttribute("type", "text");
    expect(
      within(dialog).getByRole("button", { name: "Hide password" }),
    ).toBeInTheDocument();
  });

  it("shows the delete guard message", async () => {
    const user = userEvent.setup();
    renderRoute(`/${TEST_REALM}/users/${ADA_USER}`);

    expect(
      await screen.findByRole("heading", { name: "ada@example.com" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete user" }));
    const confirm = await screen.findByRole("alertdialog");
    await user.click(
      within(confirm).getByRole("button", { name: "Delete user" }),
    );

    expect(
      await screen.findByText(
        "user still has an active session or offline session",
      ),
    ).toBeInTheDocument();
  });
});
