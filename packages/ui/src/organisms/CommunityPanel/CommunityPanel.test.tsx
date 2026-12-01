import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CommunityPanel } from "./CommunityPanel";
import { SidebarSection } from "../../molecules/SidebarSection/SidebarSection";
import { CollectionTabs } from "../../molecules/CollectionTabs/CollectionTabs";

afterEach(cleanup);

it("uses only explicit live content, never default discovery data, in both layouts", () => {
  const view = render(<CommunityPanel variant="sidebar" circleName="Your Circle" circleDetail="0 friends">
    <SidebarSection title="Friends"><p>No suggestions right now.</p></SidebarSection>
  </CommunityPanel>);
  const content = within(screen.getByRole("region", { name: "Your Circle content" }));
  expect(content.getByRole("region", { name: "Friends" })).toHaveTextContent("No suggestions right now.");
  expect(screen.queryByText("Serena")).not.toBeInTheDocument();
  view.rerender(<CommunityPanel variant="page" circleName="Your Circle" circleDetail="0 friends">
    <SidebarSection title="Friends"><p>No suggestions right now.</p></SidebarSection>
  </CommunityPanel>);
  expect(screen.queryByRole("region", { name: "Your Circle content" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Friends" })).toHaveTextContent("No suggestions right now.");
  expect(screen.getAllByRole("heading", { name: "Your Circle" })).toHaveLength(1);
});

it("places section navigation outside the content container in sidebar and page layouts", () => {
  const tabs = [{ id: "social", panelId: "social-panel", label: "Social" }, { id: "music", panelId: "music-panel", label: "Music" }];
  const navigation = <CollectionTabs tabs={tabs} selectedId="social" onSelect={vi.fn()} label="Circle sections" />;
  const view = render(<CommunityPanel variant="sidebar" circleName="Your Circle" navigation={navigation}>
    <div role="tabpanel" id="social-panel" aria-labelledby="social">Your friends</div>
  </CommunityPanel>);
  const tablist = screen.getByRole("tablist", { name: "Circle sections" });
  const content = screen.getByRole("region", { name: "Your Circle content" });
  expect(content).not.toContainElement(tablist);
  expect(tablist.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  view.rerender(<CommunityPanel variant="page" circleName="Your Circle" navigation={navigation}>
    <div role="tabpanel" id="social-panel" aria-labelledby="social">Your friends</div>
  </CommunityPanel>);
  expect(screen.getByRole("tabpanel", { name: "Social" }).parentElement).not.toContainElement(tablist);
  expect(screen.queryByRole("region", { name: "Your Circle content" })).not.toBeInTheDocument();
});
