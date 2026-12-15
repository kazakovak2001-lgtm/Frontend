Snapshot of the Crystal Collector scripts from generated project proj-0a8eb5b0-f.
One change from the generated code: CrystalCollectorServer's `states` and
`remoteEvents` declarations use Luau's table type `{[Player]: T?}`; the generated
`{[Player]?: T}` is not valid Luau and fails to parse in Roblox Studio and in the
runtime. The fixture keeps the rest unchanged.
