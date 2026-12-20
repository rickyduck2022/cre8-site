import type { Meta, StoryObj } from "@storybook/react";
import {
  Disc3,
  Friends,
  FriendsFeed,
  Headphones,
  Search,
  Settings,
} from "@craft/icons";
import { Navigation } from "./Navigation";

const sections = [
  {
    label: "Your world",
    items: [
      { label: "Feed", icon: <FriendsFeed /> },
      { label: "People", icon: <Friends />, badge: "2" },
      { label: "My dubs", icon: <Disc3 /> },
    ],
  },
  {
    label: "Explore",
    items: [
      { label: "Discover", icon: <Search /> },
      { label: "Listening room", icon: <Headphones /> },
      { label: "Settings", icon: <Settings /> },
    ],
  },
  {
    label: "Your crates",
    items: [{ label: "Late-night weapons", icon: <Disc3 /> }],
    footer: <button type="button">Add a crate</button>,
  },
];

const meta = {
  title: "Organisms/Navigation",
  component: Navigation,
  args: {
    sections,
    activeItem: "Feed",
    userName: "Meladee",
    userDetail: "Friends circle",
  },
} satisfies Meta<typeof Navigation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Sidebar: Story = {};

export const Horizontal: Story = {
  args: { variant: "horizontal" },
};

export const IconsOnly: Story = {
  args: { variant: "icons", userName: undefined },
};

export const MediaCollections: Story = {
  args: {
    activeItem: "My Stems/Presets Vault",
    sections: [
      ...(["dub", "stems-presets", "vocal"] as const).map((kind) => {
        const noun = kind === "dub" ? "Dub" : kind === "stems-presets" ? "Stems/Presets" : "Vocal";
        return {
          label: `${noun}s`, mediaKind: kind, icon: <Disc3 />,
          items: [
            { label: `${noun} Vault`, displayLabel: "Explore vault", href: `#${kind}s`, icon: <Search />, mediaKind: kind },
            { label: `My ${noun} Vault`, href: `#my-${kind}-vault`, icon: <Headphones />, variant: "vaults" as const },
            { label: `My Uploaded ${noun}s`, href: `#my-${kind}s`, icon: <Disc3 />, mediaKind: kind },
          ],
        };
      }),
      { label: "Your space", items: [
        { label: "All Uploads", href: "#all-uploads", icon: <Disc3 /> },
      ] },
    ],
  },
};

export const StudioSidebar: Story = {
  args: {
    domainActions: true,
    activeItem: "My Uploaded Dubs",
    userName: "Studio artist with a long display name",
    sections: [
      { label: "Dubs", mediaKind: "dub", icon: <Disc3 />, items: [
        { label: "Dub Vault", displayLabel: "Explore vault", href: "#dubs", mediaKind: "dub", icon: <Search /> },
        { label: "My Uploaded Dubs", href: "#my-dubs", mediaKind: "dub", badge: "123", icon: <Disc3 /> },
      ] },
      { label: "Vocals", mediaKind: "vocal", icon: <Headphones />, items: [
        { label: "Vocal Vault", displayLabel: "Explore vault", href: "#vocals", mediaKind: "vocal", icon: <Search /> },
      ] },
      { items: [], directLink: { label: "Stems/Presets", href: "#stems-presets", mediaKind: "stems-presets", icon: <Disc3 /> } },
      { label: "Communication", items: [{ label: "Messenger", href: "#messenger", icon: <Friends />, badge: "12" }] },
    ],
  },
};

export const ExpandedWhileMessaging: Story = {
  args: { ...StudioSidebar.args, activeItem: "Messenger", defaultExpandedSection: "Vocals" },
};
