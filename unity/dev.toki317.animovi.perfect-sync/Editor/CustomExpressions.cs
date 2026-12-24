using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using PackageInfo = UnityEditor.PackageManager.PackageInfo;

namespace Animovi.PerfectSync
{
    public static class CustomExpressions
    {
        public const string ClipFolder = "Assets/Perfect Sync";
        static InvalidOperationException Incompatible(string member)
        {
            var version = PackageInfo.FindForAssetPath("Packages/com.github.hkrn.ndmf-vrm-exporter/package.json")?.version ?? "unknown";
            return new InvalidOperationException($"NDMF VRM Exporter {version}: expected {member}. Check animovi Perfect Sync compatibility.");
        }
        // The exporter's types are internal, so the add-on edits its component through serialized properties.
        static SerializedProperty Customs(SerializedObject so) => so.FindProperty("expressionCustomBlendShapes") ?? throw Incompatible("expressionCustomBlendShapes");
        static SerializedProperty Field(SerializedProperty entry, string name) => entry.FindPropertyRelative(name) ?? throw Incompatible(entry.propertyPath + "." + name);

        public static Row<SkinnedMeshRenderer>[] Plan(Component component)
        {
            using var so = new SerializedObject(component);
            var customs = Customs(so);
            var names = Enumerable.Range(0, customs.arraySize).Select(i =>
            {
                var entry = customs.GetArrayElementAtIndex(i);
                var name = Field(entry, "expressionName").stringValue;
                if (!string.IsNullOrEmpty(name)) return name;
                return Field(entry, "baseType").enumValueIndex == 0 ? Field(entry, "blendShapeName").stringValue
                    : Field(entry, "blendShapeAnimationClip").objectReferenceValue?.name;
            });
            return Resolver.Plan(component.GetComponentsInChildren<SkinnedMeshRenderer>(true).Where(r => r.sharedMesh)
                .SelectMany(r => Enumerable.Range(0, r.sharedMesh.blendShapeCount)
                    .Select(i => (r, r.sharedMesh.GetBlendShapeName(i), IsActiveIn(component.transform, r.transform)))), names);
        }

        // Ignores the avatar root and its parents, because many scenes keep an avatar switched off.
        static bool IsActiveIn(Transform avatar, Transform transform)
        {
            for (; transform != avatar; transform = transform.parent)
                if (!transform.gameObject.activeSelf) return false;
            return true;
        }

        // Undo removes the entries but not the clip files, so adding again must find those files.
        static AnimationClip Find(string folder, EditorCurveBinding binding, float weight) =>
            AssetDatabase.FindAssets("t:AnimationClip", new[] { folder })
                .Select(guid => AssetDatabase.LoadAssetAtPath<AnimationClip>(AssetDatabase.GUIDToAssetPath(guid)))
                .FirstOrDefault(clip => AnimationUtility.GetCurveBindings(clip).SequenceEqual(new[] { binding }) &&
                    AnimationUtility.GetEditorCurve(clip, binding).keys is { Length: 1 } keys && keys[0].value == weight);

        public static void Apply(Component component, IEnumerable<Row<SkinnedMeshRenderer>> rows, string folder = ClipFolder)
        {
            using var so = new SerializedObject(component);
            var entries = Customs(so);
            var type = Type.GetType("com.github.hkrn.VrmExpressionProperty, NDMFVRMExporter") ?? throw Incompatible("VrmExpressionProperty");
            var clips = new Dictionary<string, AnimationClip>();
            foreach (var row in rows.Where(r => r.Selected))
            {
                entries.arraySize++;
                var entry = entries.GetArrayElementAtIndex(entries.arraySize - 1);
                // Unity's array resize copies the last entry, including its binary and override settings.
                entry.boxedValue = Activator.CreateInstance(type);
                Field(entry, "expressionName").stringValue = row.Channel;
                if (row.Weight == 1)
                {
                    Field(entry, "skinnedMeshRenderer").objectReferenceValue = row.Mesh;
                    Field(entry, "blendShapeName").stringValue = row.Shape;
                }
                else
                {
                    if (!clips.TryGetValue(row.Shape, out var clip))
                    {
                        if (!AssetDatabase.IsValidFolder(folder) &&
                            AssetDatabase.GUIDToAssetPath(AssetDatabase.CreateFolder("Assets", Path.GetFileName(folder))) != folder)
                            throw new IOException("Cannot create " + folder);
                        var path = AnimationUtility.CalculateTransformPath(row.Mesh.transform, component.transform);
                        var binding = EditorCurveBinding.FloatCurve(path, typeof(SkinnedMeshRenderer), "blendShape." + row.Shape);
                        clip = Find(folder, binding, 100 * row.Weight);
                        if (!clip)
                        {
                            clip = new AnimationClip();
                            AnimationUtility.SetEditorCurve(clip, binding, new AnimationCurve(new Keyframe(0, 100 * row.Weight)));
                            var asset = AssetDatabase.GenerateUniqueAssetPath($"{folder}/{row.Shape} {row.WeightLabel}.anim");
                            AssetDatabase.CreateAsset(clip, asset);
                            if (!AssetDatabase.Contains(clip)) throw new IOException("Cannot save " + asset);
                        }
                        clips.Add(row.Shape, clip);
                    }
                    Field(entry, "baseType").enumValueIndex = 1;
                    Field(entry, "blendShapeAnimationClip").objectReferenceValue = clip;
                }
            }
            so.ApplyModifiedProperties();
        }
    }
}
