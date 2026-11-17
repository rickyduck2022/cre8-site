import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { PrivateDeliveryField, privateDeliveryValid } from "./PrivateDeliveryField";
import type { Buddy, PrivateDeliverySelection } from "../../types/domain";

const buddies: Buddy[] = Array.from({ length: 20 }, (_, index) => ({ id: `friend-${index}`, userId: `user-${index}`,
  username: `friend${index}`, displayName: `Friend ${index}`, presence: "online", genre: "", role: "", bio: "", groups: [] }));
afterEach(cleanup);
function Example() {
  const [value, setValue] = useState<PrivateDeliverySelection>({ mode: "none" });
  return <><PrivateDeliveryField buddies={buddies} title="Studio sessions" value={value} onChange={setValue} pack />
    <button disabled={!privateDeliveryValid(value)}>Publish</button></>;
}
it("keeps delivery optional, explains explicit access and preserves choices across modes", () => {
  render(<Example />);
  expect(screen.getByRole("radio", { name: /Keep private/ })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /Create group conversation/ }));
  expect(screen.getByLabelText("Group name")).toHaveValue("Studio sessions");
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friend 0 @friend0" }));
  expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friend 1 @friend1" }));
  expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  expect(screen.getByText(/even before they accept/)).toHaveTextContent("all current files");
  fireEvent.click(screen.getByRole("radio", { name: /Send individually/ }));
  expect(screen.getByRole("checkbox", { name: "Friend 0 @friend0" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: /Keep private/ }));
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
});
it("reserves the creator's place and prevents selecting a twentieth invitee", () => {
  render(<Example />);
  fireEvent.click(screen.getByRole("radio", { name: /Create group conversation/ }));
  for (let index = 0; index < 19; index++) fireEvent.click(screen.getByRole("checkbox", { name: `Friend ${index} @friend${index}` }));
  expect(screen.getByRole("checkbox", { name: "Friend 19 @friend19" })).toBeDisabled();
  expect(screen.getByRole("checkbox", { name: "Friend 0 @friend0" })).toBeEnabled();
  fireEvent.click(screen.getByRole("checkbox", { name: "Friend 0 @friend0" }));
  expect(screen.getByRole("checkbox", { name: "Friend 19 @friend19" })).toBeEnabled();
});
