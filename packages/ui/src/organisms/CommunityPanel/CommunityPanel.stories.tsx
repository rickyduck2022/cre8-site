import type { Meta, StoryObj } from "@storybook/react";
import { useId, useState } from "react";
import { CommunityPanel, type CommunityPanelProps } from "./CommunityPanel";
import { CollectionTabs } from "../../molecules/CollectionTabs/CollectionTabs";
import { AudioPlayer } from "../AudioPlayer/AudioPlayer";
import { ArtistCard } from "../../molecules/ArtistCard/ArtistCard";
import { SidebarSection } from "../../molecules/SidebarSection/SidebarSection";
import { GroupInvitationCard } from "../GroupInvitationCard/GroupInvitationCard";
import { InviteCard } from "../InviteCard/InviteCard";
import { Button } from "../../atoms/Button/Button";
import { ListMusic, Mail, MessageCircle, Users } from "@craft/icons";

const meta = {
  title: "Organisms/CommunityPanel",
  component: CommunityPanel,
} satisfies Meta<typeof CommunityPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const content = <div>
  <SidebarSection title="Group Invitations" icon={<Mail />}>
    <GroupInvitationCard compact invite={{ id: "invite", groupId: "studio", name: "Late Night Studio", inviter: "Amber" }}
      onRespond={async () => true} />
  </SidebarSection>
  <SidebarSection title="Online friends" icon={<Users />}>
    <ArtistCard variant="compact" name="Amber with a very long artist name" username="amber" detail="Online" aListApproved
      action={<Button social size="small" leadingIcon={<MessageCircle />} aria-label="Message Amber">Message</Button>} />
  </SidebarSection>
  <SidebarSection title="Suggested friends" icon={<UserPlus />}>
    <ArtistCard variant="compact" name="Visitor" username="visitor" detail="Jungle"
      action={<Button social size="small" variant="primary">Add</Button>} />
  </SidebarSection>
  <SidebarSection title="Grow your circle" icon={<UserPlus />}>
    <InviteCard variant="embedded" title="Bring your people together" description="Share a reusable signup link, valid for seven days." actionVariant="primary" />
  </SidebarSection>
</div>;

export const Sidebar: Story = {
  args: { variant: "sidebar", circleName: "Your Circle", circleDetail: "1 friend", children: content },
  decorators: [(Story) => <div style={{ display: "grid", height: "36rem", width: "18rem" }}><Story /></div>],
};

export const MobilePage: Story = {
  args: { ...Sidebar.args, variant: "page" },
  decorators: [(Story) => <div style={{ maxWidth: "22rem" }}><Story /></div>],
};

export const EmptyPage: Story = {
  args: {
    variant: "page", circleName: "Your Circle", circleDetail: "0 friends",
    children: <><SidebarSection title="Online friends" icon={<Users />}><p>No mutual friends online right now.</p></SidebarSection><SidebarSection title="Suggested friends" icon={<UserPlus />}><p>No suggestions right now.</p></SidebarSection></>,
  },
};

function TabbedPanel({ children, ...props }: CommunityPanelProps) {
  const id = useId();
  const tabs = [
    { id: `${id}-social`, panelId: `${id}-social-panel`, label: "Social", icon: <Users /> },
    { id: `${id}-music`, panelId: `${id}-music-panel`, label: "Music", icon: <ListMusic /> },
  ];
  const [selected, setSelected] = useState(tabs[0].id);
  const musicTabs = [
    { id: `${id}-recent`, panelId: `${id}-recent-panel`, label: "Recently Played" },
    { id: `${id}-latest`, panelId: `${id}-latest-panel`, label: "Latest Releases" },
  ];
  const [music, setMusic] = useState(musicTabs[0].id);
  return <CommunityPanel {...props} scrollResetKey={`${selected}:${music}`}
    navigation={<>
      <CollectionTabs className="community-rail__tabs" tabs={tabs} selectedId={selected} onSelect={setSelected} label="Your Circle sections" />
      {selected === tabs[1].id && <CollectionTabs variant="pills" tabs={musicTabs} selectedId={music} onSelect={setMusic} label="Circle music" />}
    </>}>
    <div id={tabs[0].panelId} role="tabpanel" aria-labelledby={tabs[0].id} hidden={selected !== tabs[0].id}>{children}</div>
    <div id={tabs[1].panelId} role="tabpanel" aria-labelledby={tabs[1].id} hidden={selected !== tabs[1].id}>
      {musicTabs.map((tab) => <div key={tab.id} id={tab.panelId} role="tabpanel" aria-labelledby={tab.id} hidden={music !== tab.id}>
        <SidebarSection title={tab.label} icon={<ListMusic />} description={tab === musicTabs[0] ? "Pick up where you left off." : "New music from mutual friends."}>
          <AudioPlayer variant="inline" transportVariant="minimal" track={{ title: "Night Drive", artist: "Amber", duration: "03:00" }} />
        </SidebarSection>
      </div>)}
    </div>
  </CommunityPanel>;
}

export const TabbedSidebar: Story = {
  ...Sidebar,
  render: (args) => <TabbedPanel {...args} />,
};

export const TabbedMobile: Story = {
  ...MobilePage,
  render: (args) => <TabbedPanel {...args} />,
};

export const Loading: Story = {
  ...TabbedSidebar,
  args: { ...Sidebar.args, children: <SidebarSection title="Online friends" icon={<Users />}><p role="status">Loading online friends…</p></SidebarSection> },
};

function RetryPreview() {
  const [failed, setFailed] = useState(true);
  return failed ? <div role="alert"><p>Unable to load your circle.</p>
    <Button size="small" variant="secondary" onClick={() => setFailed(false)}>Retry</Button></div> : content;
}

export const Retry: Story = {
  ...TabbedSidebar,
  args: { ...Sidebar.args, children: <RetryPreview /> },
};
