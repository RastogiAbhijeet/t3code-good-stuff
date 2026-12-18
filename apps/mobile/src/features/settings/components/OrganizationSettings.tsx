import {
  DEFAULT_ORGANIZATION_ID,
  type EnvironmentId,
  type OrganizationId,
} from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";
import { AppTextInput } from "../../../components/ui/AppText";
import { Button } from "../../../components/ui/Button";
import { uuidv4 } from "../../../lib/uuid";
import { useServerConfigs } from "../../../state/entities";
import { serverEnvironment } from "../../../state/server";
import { useAtomCommand } from "../../../state/use-atom-command";
import { ListFilterMenu } from "../../layout/workspace/ListFilterMenu";
import { SettingsSection } from "./SettingsSection";

export function OrganizationSettings({
  environmentId,
  label,
}: {
  environmentId: EnvironmentId;
  label: string;
}) {
  const gt = useGT();
  const [selected, select] = useState<OrganizationId | null>(null);
  const options = useServerConfigs().get(environmentId)?.settings.projectOrganizations ?? {};
  const defaultName = gt`Default organization`;
  const organization =
    selected === DEFAULT_ORGANIZATION_ID
      ? {
          name: defaultName,
          projectsFolder: options[DEFAULT_ORGANIZATION_ID]?.projectsFolder ?? null,
        }
      : selected === null
        ? undefined
        : options[selected];
  return (
    <SettingsSection title={gt`Organizations on ${{ environment: label }}`}>
      <View className="items-start gap-2 p-4">
        <ListFilterMenu
          label={organization?.name ?? gt`Add organization`}
          accessibilityLabel={gt`Organization`}
          actions={[
            { id: "", title: gt`Add organization` },
            { id: DEFAULT_ORGANIZATION_ID, title: defaultName },
            ...Object.entries(options)
              .filter(([id]) => id !== DEFAULT_ORGANIZATION_ID)
              .map(([id, option]) => ({ id, title: option.name })),
          ]}
          onSelect={(id) => select(id || null)}
        />
        <OrganizationForm
          key={selected ?? ""}
          environmentId={environmentId}
          selected={selected}
          name={organization?.name ?? ""}
          folder={organization?.projectsFolder ?? ""}
          onSave={select}
        />
      </View>
    </SettingsSection>
  );
}

function OrganizationForm(props: {
  environmentId: EnvironmentId;
  selected: OrganizationId | null;
  name: string;
  folder: string;
  onSave: (id: OrganizationId) => void;
}) {
  const gt = useGT();
  const [name, setName] = useState(props.name);
  const [folder, setFolder] = useState(props.folder);
  const [saving, setSaving] = useState(false);
  const save = useAtomCommand(serverEnvironment.updateSettings);
  return (
    <View className="w-full gap-2">
      <AppTextInput
        className="h-11 rounded-xl border border-border-subtle px-3 text-foreground"
        editable={props.selected !== DEFAULT_ORGANIZATION_ID}
        accessibilityLabel={gt`Organization name`}
        placeholder={gt`Organization name`}
        value={name}
        onChangeText={setName}
        maxLength={100}
      />
      <AppTextInput
        className="h-11 rounded-xl border border-border-subtle px-3 text-foreground"
        accessibilityLabel={gt`Default projects folder on this machine (optional)`}
        placeholder={gt`Default projects folder on this machine (optional)`}
        autoCapitalize="none"
        autoCorrect={false}
        value={folder}
        onChangeText={setFolder}
      />
      <Button
        label={gt`Save organization`}
        disabled={saving || !name.trim()}
        onPress={async () => {
          if (saving || !name.trim()) return;
          setSaving(true);
          const id = props.selected ?? uuidv4();
          const result = await save({
            environmentId: props.environmentId,
            input: {
              patch: {
                projectOrganizations: {
                  [id]: { name: name.trim(), projectsFolder: folder.trim() || null },
                },
              },
            },
          });
          setSaving(false);
          if (result._tag === "Success") props.onSave(id);
        }}
      />
    </View>
  );
}
