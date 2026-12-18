import type { OrganizationFolderListItem } from "@t3tools/client-runtime/state/home-project-scopes";
import { DEFAULT_ORGANIZATION_ID, type EnvironmentId } from "@t3tools/contracts";
import { CommonActions, useNavigation } from "@react-navigation/native";
import { useGT } from "gt-react-native";
import { View } from "react-native";
import { Button } from "../../components/ui/Button";
import { useServerConfigs } from "../../state/entities";

export function OrganizationFolderRow(props: {
  item: OrganizationFolderListItem;
  selected: boolean;
  environmentId: EnvironmentId | null;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const configs = useServerConfigs();
  const { id, label, collapsed } = props.item;
  const target =
    id === DEFAULT_ORGANIZATION_ID
      ? (props.environmentId ?? configs.keys().next().value)
      : Array.from(configs).find(([, config]) =>
          Object.hasOwn(config.settings.projectOrganizations ?? {}, id),
        )?.[0];
  return (
    <View className="flex-row items-center justify-between gap-1">
      <Button
        size="compact"
        tone="text"
        icon={collapsed ? "chevron.right" : "chevron.down"}
        label=""
        accessibilityLabel={
          collapsed ? gt`Expand ${{ name: label }}` : gt`Collapse ${{ name: label }}`
        }
        onPress={props.onToggle}
      />
      <View className="min-w-0 flex-1">
        <Button
          size="compact"
          tone={props.selected ? "primary" : "text"}
          label={label}
          onPress={props.onSelect}
        />
      </View>
      {target === undefined ? null : (
        <Button
          size="compact"
          tone="text"
          icon="plus"
          label=""
          accessibilityLabel={gt`New chat in ${{ name: label }}`}
          onPress={() =>
            navigation.dispatch(
              CommonActions.navigate("AddProjectNew", {
                environmentId: target,
                organizationId: id,
              }),
            )
          }
        />
      )}
    </View>
  );
}
