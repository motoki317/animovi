using System.Linq;
using UnityEditor;
using UnityEngine;

namespace Animovi.PerfectSync
{
    internal sealed class PerfectSyncWindow : EditorWindow
    {
        Component component;
        Row<SkinnedMeshRenderer>[] rows;
        Vector2 scroll;

        [MenuItem("CONTEXT/NdmfVrmExporterComponent/Add Perfect Sync Expressions…")]
        static void Open(MenuCommand command)
        {
            var window = CreateInstance<PerfectSyncWindow>();
            window.component = (Component)command.context;
            window.rows = CustomExpressions.Plan(window.component);
            window.titleContent = new GUIContent("Perfect Sync — " + window.component.name);
            window.minSize = new Vector2(620, 420);
            window.ShowModalUtility();
        }

        static string Status(State state) => state switch
        {
            State.AlreadySet => "already set", State.Inactive => "on an inactive mesh",
            State.Ambiguous => "on several meshes", State.NotFound => "not found",
            _ => throw new System.ArgumentOutOfRangeException(nameof(state))
        };

        void OnGUI()
        {
            if (!component || rows == null) { Close(); return; }
            using (new EditorGUILayout.HorizontalScope(EditorStyles.toolbar))
            {
                GUILayout.Space(22);
                Cells("Expression", "Mesh", "Blendshape", "Weight");
            }
            using (var view = new EditorGUILayout.ScrollViewScope(scroll))
            {
                scroll = view.scrollPosition;
                foreach (var row in rows)
                {
                    using var line = new EditorGUILayout.HorizontalScope();
                    var matched = row.Status == State.Matched;
                    using var disabled = new EditorGUI.DisabledScope(!matched);
                    row.Selected = GUILayout.Toggle(row.Selected, GUIContent.none, GUILayout.Width(18));
                    var mesh = matched ? AnimationUtility.CalculateTransformPath(row.Mesh.transform, component.transform) : Status(row.Status);
                    Cells(row.Channel, mesh == "" ? component.name : mesh, row.Shape ?? "—", matched ? row.WeightLabel : "—");
                }
            }
            var count = rows.Count(r => r.Selected);
            var summary = rows.Where(r => r.Status != State.Matched).GroupBy(r => r.Status).Select(g => $"{g.Count()} {Status(g.Key)}");
            GUILayout.Label(string.Join(" · ", summary.Prepend($"{count} to add")), EditorStyles.boldLabel);
            if (rows.Any(r => r.Selected && r.Weight < 1)) GUILayout.Label("50% clips → " + CustomExpressions.ClipFolder + "/");
            using (new EditorGUILayout.HorizontalScope())
            {
                GUILayout.FlexibleSpace();
                if (GUILayout.Button("Cancel")) Close();
                using var disabled = new EditorGUI.DisabledScope(count == 0);
                if (GUILayout.Button($"Add {count} Expressions")) { CustomExpressions.Apply(component, rows); Close(); }
            }
        }

        static void Cells(string expression, string mesh, string shape, string weight)
        {
            GUILayout.Label(expression, GUILayout.Width(150));
            GUILayout.Label(new GUIContent(mesh, mesh), GUILayout.MinWidth(140));
            GUILayout.Label(shape, GUILayout.Width(158));
            GUILayout.Label(weight, GUILayout.Width(60));
        }
    }
}
