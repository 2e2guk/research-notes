# frozen_string_literal: true

require "json"
require "time"

# Measure the final Pages files, including the report itself. Never enumerate
# source drafts, Git objects or individual attachment names in the public JSON.
Jekyll::Hooks.register :site, :post_write, priority: :low do |site|
  target = File.join(site.dest, "admin", "storage.json")
  next unless File.file?(File.join(site.dest, "admin", "index.html"))

  report = {
    builtAt: Time.now.utc.iso8601, bytes: 0, images: 0, imageBytes: 0, posts: {}
  }
  total = 0
  Dir.glob("**/*", base: site.dest).each do |path|
    full = File.join(site.dest, path)
    next if full == target || !File.file?(full) || File.symlink?(full)

    size = File.size(full)
    total += size
    next unless path.match?(/\.(?:avif|bmp|gif|heic|jpe?g|png|svg|tiff?|webp)$/i)

    report[:images] += 1
    report[:imageBytes] += size
    match = path.match(%r{\Aassets/posts/([^/]+)/images/})
    next unless match

    post = (report[:posts][match[1]] ||= { images: 0, bytes: 0 })
    post[:images] += 1
    post[:bytes] += size
  end

  report[:bytes] = total
  loop do
    json = JSON.generate(report)
    break File.binwrite(target, json) if report[:bytes] == total + json.bytesize

    report[:bytes] = total + json.bytesize
  end
end
