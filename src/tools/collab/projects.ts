import type { Bitrix24ApiClient } from "../../api-client.js";
import type { ToolDefinition } from "../../types.js";
import { createActionTool } from "../framework.js";
import { P } from "../params.js";
import { API_VERSION } from "../../constants.js";

export function createProjectsTool(client: Bitrix24ApiClient): ToolDefinition {
  return createActionTool(
    "bx24_projects",
    `Bitrix24 groups/projects (соц. сеть): CRUD, members, owner. Methods sonet_group.* (${API_VERSION}). RU/EN: проект, группа, рабочая группа, создать проект, участники / project, group, create project, members.`,
    ["create", "get", "list", "update", "delete", "user_list", "user_add", "user_invite", "user_update", "user_delete", "set_owner"],
    {
      id: P.id, fields: { type: "object", description: "Group fields: NAME, DESCRIPTION, VISIBLE, OPENED, PROJECT, KEYWORDS, SUBJECT_ID." },
      filter: { type: "object", description: "Group filter (UPPER-CASE keys): ID, NAME, %NAME, ACTIVE, PROJECT, CLOSED, OWNER_ID" }, order: P.order, start: P.start,
      userId: P.userId,
      role: { type: "string", description: "Member role for user_update: A owner, E moderator, K member" },
    },
    {
      // sonet_group.* reads params case-sensitively in UPPER CASE (lower-case `filter` is silently ignored).
      create: { restMethod: "sonet_group.create", httpVerb: "POST", bodyParam: "fields" },
      get: { restMethod: "sonet_group.get", httpVerb: "POST", pathParams: ["id"], handler: (c, a) => c.callMethod("sonet_group.get", { FILTER: { ID: a.id } }) },
      list: { restMethod: "sonet_group.get", httpVerb: "POST", isList: true, queryParams: ["filter", "order", "start"], rename: { filter: "FILTER", order: "ORDER" } },
      update: { restMethod: "sonet_group.update", httpVerb: "POST", pathParams: ["id"], bodyParam: "fields", rename: { id: "GROUP_ID" } },
      delete: { restMethod: "sonet_group.delete", httpVerb: "POST", pathParams: ["id"], rename: { id: "GROUP_ID" } },
      user_list: { restMethod: "sonet_group.user.get", httpVerb: "POST", pathParams: ["id"], rename: { id: "ID" } },
      user_add: { restMethod: "sonet_group.user.add", httpVerb: "POST", pathParams: ["id", "userId"], rename: { id: "GROUP_ID", userId: "USER_ID" } },
      user_invite: { restMethod: "sonet_group.user.invite", httpVerb: "POST", pathParams: ["id", "userId"], rename: { id: "GROUP_ID", userId: "USER_ID" } },
      user_update: { restMethod: "sonet_group.user.update", httpVerb: "POST", pathParams: ["id", "userId", "role"], rename: { id: "GROUP_ID", userId: "USER_ID", role: "ROLE" } },
      user_delete: { restMethod: "sonet_group.user.delete", httpVerb: "POST", pathParams: ["id", "userId"], rename: { id: "GROUP_ID", userId: "USER_ID" } },
      set_owner: { restMethod: "sonet_group.setowner", httpVerb: "POST", pathParams: ["id", "userId"], rename: { id: "GROUP_ID", userId: "USER_ID" } },
    },
    client,
    {
      create: "Create a group/project", get: "Get a group by ID", list: "List/filter groups",
      update: "Update a group", delete: "Delete a group (destructive)",
      user_list: "List group members", user_add: "Add a member", user_invite: "Invite a user to a group",
      user_update: "Update a member role", user_delete: "Remove a member (destructive)",
      set_owner: "Set a new group owner",
    },
  );
}