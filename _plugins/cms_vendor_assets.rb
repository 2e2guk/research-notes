# frozen_string_literal: true

# The pinned jekyll-terser version has no path-exclusion option. Its generator
# wraps every .js file except *.min.js. After generators finish, restore only
# the vendored CMS JavaScript to ordinary static files so their bytes, imports,
# and licenses remain exactly as distributed.
Jekyll::Hooks.register :site, :pre_render do |site|
  vendor_root = File.join(site.source, "admin", "vendor") + File::SEPARATOR

  site.static_files.map! do |file|
    path = File.expand_path(file.path)
    next file unless path.start_with?(vendor_root) && File.extname(path) == ".js"

    relative = path.delete_prefix(site.source + File::SEPARATOR)
    Jekyll::StaticFile.new(site, site.source, File.dirname(relative), File.basename(relative))
  end
end
