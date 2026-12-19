import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { DragHandle } from "../../atoms/DragHandle/DragHandle";
import { SortableList } from "./SortableList";

const names: Record<string, string> = { one: "Night Drive", two: "Sunrise", three: "Midnight" };

function Example() {
  const [items, setItems] = useState(["one", "two", "three"]);
  return (
    <SortableList
      items={items}
      ariaLabel="Pack tracks"
      getItemLabel={(id) => names[id]}
      onReorder={setItems}
      renderItem={(id, controls) => (
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <DragHandle label={`Drag to reorder ${names[id]}`} {...controls.dragHandleProps} />
          <span>{names[id]}</span>
          <button type="button" disabled={!controls.canMoveUp} onClick={controls.moveUp}>Move up</button>
          <button type="button" disabled={!controls.canMoveDown} onClick={controls.moveDown}>Move down</button>
        </span>
      )}
    />
  );
}

const meta = {
  title: "Molecules/SortableList",
  component: SortableList,
  tags: ["autodocs"],
  args: { items: ["one", "two", "three"], onReorder: () => {}, renderItem: () => null },
  render: () => <Example />,
} satisfies Meta<typeof SortableList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reorderable: Story = {};
